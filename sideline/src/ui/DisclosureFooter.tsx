interface DisclosureFooterProps {
    fixtureLabel: string;
    isFixture: boolean;
}

function DisclosureFooter({ fixtureLabel, isFixture }: DisclosureFooterProps) {
    return (
        <footer className="disclosure-footer">
            <p>
                <strong>Devnet play money.</strong> Sideline is a read-only cockpit. It never holds funds, never signs trades, and is not a venue.
                {isFixture
                    ? ` Scores and positions shown are fixture data: ${fixtureLabel}.`
                    : ' Scores are venue-provided via the Jupiter Prediction API.'}
            </p>
            <p>
                Market criteria are quoted verbatim from each venue. Sideline does not interpret, restate, or guarantee market rules. Resolution authority is shown per position.
            </p>
            <p>
                Sports data: soccer competitions only. No NFL or NBA markets. Not investment advice, not a betting recommendation, not available where prohibited.
            </p>
        </footer>
    );
}

export default DisclosureFooter;
