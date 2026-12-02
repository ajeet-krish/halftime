use {
    anchor_lang::{
        prelude::Pubkey,
        solana_program::{instruction::Instruction, system_program},
        AccountDeserialize, InstructionData, ToAccountMetas,
    },
    litesvm::{types::TransactionResult, LiteSVM},
    solana_keypair::Keypair,
    solana_message::{Message, VersionedMessage},
    solana_signer::Signer,
    solana_transaction::versioned::VersionedTransaction,
};

const RECORD_HASH_FIRST: [u8; 32] = [1u8; 32];
const RECORD_HASH_SECOND: [u8; 32] = [2u8; 32];

fn setup() -> (LiteSVM, Keypair) {
    let program_id = resolution_record::id();
    let authority = Keypair::new();
    let mut svm = LiteSVM::new();
    let bytes = include_bytes!(concat!(
        env!("CARGO_TARGET_TMPDIR"),
        "/../deploy/resolution_record.so"
    ));
    svm.add_program(program_id, bytes).unwrap();
    svm.airdrop(&authority.pubkey(), 1_000_000_000).unwrap();
    (svm, authority)
}

fn send(
    svm: &mut LiteSVM,
    instructions: &[Instruction],
    fee_payer: &Keypair,
    signers: &[&Keypair],
) -> TransactionResult {
    svm.expire_blockhash();
    let blockhash = svm.latest_blockhash();
    let message = Message::new_with_blockhash(instructions, Some(&fee_payer.pubkey()), &blockhash);
    let transaction =
        VersionedTransaction::try_new(VersionedMessage::Legacy(message), signers).unwrap();
    svm.send_transaction(transaction)
}

fn chain_head_address() -> Pubkey {
    Pubkey::find_program_address(
        &[resolution_record::constants::CHAIN_HEAD_SEED],
        &resolution_record::id(),
    )
    .0
}

fn initialize_ix(authority: &Pubkey, chain_head: &Pubkey) -> Instruction {
    Instruction::new_with_bytes(
        resolution_record::id(),
        &resolution_record::instruction::Initialize {}.data(),
        resolution_record::accounts::Initialize {
            authority: *authority,
            chain_head: *chain_head,
            system_program: system_program::ID,
        }
        .to_account_metas(None),
    )
}

fn append_record_ix(chain_head: &Pubkey, authority: &Pubkey, record_hash: [u8; 32]) -> Instruction {
    Instruction::new_with_bytes(
        resolution_record::id(),
        &resolution_record::instruction::AppendRecord { record_hash }.data(),
        resolution_record::accounts::AppendRecord {
            chain_head: *chain_head,
            authority: *authority,
        }
        .to_account_metas(None),
    )
}

fn read_chain_head(svm: &LiteSVM, address: &Pubkey) -> resolution_record::state::ChainHead {
    let account = svm
        .get_account(address)
        .expect("chain head account should exist");
    let mut data: &[u8] = &account.data;
    resolution_record::state::ChainHead::try_deserialize(&mut data)
        .expect("chain head data should deserialize")
}

fn assert_anchor_error(
    result: TransactionResult,
    error_name: &str,
    error_code: u32,
    context: &str,
) {
    let failure = result.expect_err(context);
    let err_debug = format!("{:?}", failure.err);
    let code_token = format!("Custom({error_code})");
    assert!(
        err_debug.contains(&code_token),
        "{context}: expected {code_token}, got {err_debug}"
    );
    let name_token = format!("Error Code: {error_name}");
    assert!(
        failure
            .meta
            .logs
            .iter()
            .any(|log| log.contains(name_token.as_str())),
        "{context}: expected a log line naming {error_name}, got {:?}",
        failure.meta.logs
    );
}

#[test]
fn initialize_then_append_two_records() {
    let (mut svm, authority) = setup();
    let chain_head = chain_head_address();

    send(
        &mut svm,
        &[initialize_ix(&authority.pubkey(), &chain_head)],
        &authority,
        &[&authority],
    )
    .expect("initialize should succeed");

    let state = read_chain_head(&svm, &chain_head);
    assert_eq!(state.authority, authority.pubkey());
    assert_eq!(state.count, 0);
    assert_eq!(state.last_hash, [0u8; 32]);

    send(
        &mut svm,
        &[append_record_ix(
            &chain_head,
            &authority.pubkey(),
            RECORD_HASH_FIRST,
        )],
        &authority,
        &[&authority],
    )
    .expect("first append should succeed");

    let state = read_chain_head(&svm, &chain_head);
    assert_eq!(state.count, 1);
    assert_eq!(state.last_hash, RECORD_HASH_FIRST);

    send(
        &mut svm,
        &[append_record_ix(
            &chain_head,
            &authority.pubkey(),
            RECORD_HASH_SECOND,
        )],
        &authority,
        &[&authority],
    )
    .expect("second append should succeed");

    let state = read_chain_head(&svm, &chain_head);
    assert_eq!(state.count, 2);
    assert_eq!(
        state.last_hash, RECORD_HASH_SECOND,
        "stored head hash must match the hash the client submitted in the second append"
    );
}

#[test]
fn append_record_by_non_authority_signer_fails() {
    let (mut svm, authority) = setup();
    let intruder = Keypair::new();
    svm.airdrop(&intruder.pubkey(), 1_000_000_000).unwrap();
    let chain_head = chain_head_address();

    send(
        &mut svm,
        &[initialize_ix(&authority.pubkey(), &chain_head)],
        &authority,
        &[&authority],
    )
    .expect("initialize should succeed");

    let result = send(
        &mut svm,
        &[append_record_ix(
            &chain_head,
            &intruder.pubkey(),
            RECORD_HASH_FIRST,
        )],
        &authority,
        &[&authority, &intruder],
    );
    assert_anchor_error(
        result,
        "UnauthorizedSigner",
        resolution_record::error::ErrorCode::UnauthorizedSigner.into(),
        "append by non-authority signer",
    );

    let state = read_chain_head(&svm, &chain_head);
    assert_eq!(state.count, 0);
    assert_eq!(state.last_hash, [0u8; 32]);
}

#[test]
fn double_initialize_fails() {
    let (mut svm, authority) = setup();
    let chain_head = chain_head_address();

    send(
        &mut svm,
        &[initialize_ix(&authority.pubkey(), &chain_head)],
        &authority,
        &[&authority],
    )
    .expect("first initialize should succeed");

    let result = send(
        &mut svm,
        &[initialize_ix(&authority.pubkey(), &chain_head)],
        &authority,
        &[&authority],
    );
    assert_anchor_error(
        result,
        "AlreadyInitialized",
        resolution_record::error::ErrorCode::AlreadyInitialized.into(),
        "second initialize",
    );

    let state = read_chain_head(&svm, &chain_head);
    assert_eq!(state.authority, authority.pubkey());
    assert_eq!(state.count, 0);
    assert_eq!(state.last_hash, [0u8; 32]);
}
