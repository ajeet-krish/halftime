// Thin CLI entry for the devnet provenance driver.
//
// Run with: npx vite-node scripts/record-provenance.ts
// The config module reads import.meta.env, so a Vite-aware runner is required.
// This file is never imported by anything, so it executes main() directly
// with no environment guard. All logic lives in ./provenanceWriter.

import type { ProvenanceRecord } from "../src/data/source";
import { explorerTxUrl } from "../src/solana/config";
import { GENESIS_HASH } from "../src/solana/provenance";

import { errorMessage, writeRecord } from "./provenanceWriter";

async function main(): Promise<void> {
    const record: ProvenanceRecord = {
        marketId: "mkt-ars-che-1",
        outcome: "YES",
        source: "halftime-demo",
        timestamp: Date.now(),
        priorHash: GENESIS_HASH,
    };
    const { signature, proofPath } = await writeRecord(record);
    console.log(`signature: ${signature}`);
    console.log(`explorer: ${explorerTxUrl(signature)}`);
    console.log(`proof: ${proofPath}`);
}

main().catch((error: unknown) => {
    console.error(`record-provenance failed: ${errorMessage(error)}`);
    process.exitCode = 1;
});
