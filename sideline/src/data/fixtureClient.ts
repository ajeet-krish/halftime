/**
 * Fixture replay adapter for Sideline. Serves a captured fixture slate through
 * the PredictionSource contract with zero network calls. This is the default
 * demo mode, and it never fetches or records anything over the network.
 *
 * Money convention: position.sizeCents is a decimal string in JSON and is
 * converted to bigint at this boundary, never in the UI.
 */

import type {
    Match,
    Position,
    PredictionSource,
    ProvenanceRecord,
    SourceMode,
} from "./source";

/**
 * JSON-facing position. Same as Position except sizeCents, which is a decimal
 * string at any JSON boundary (for example "2500" for twenty five dollars).
 */
export type FixturePosition = Omit<Position, "sizeCents"> & { sizeCents: string };

/**
 * In-memory shape of a fixture JSON file under sideline/fixtures/. Field names
 * mirror the JSON keys exactly so the file loads without a mapping layer.
 */
export interface FixtureData {
    /** fixture schema version, currently 1 */
    schema_version: number;
    /** badge text shown in the UI, e.g. "fixture data: ..." */
    label: string;
    /** epoch ms of capture */
    captured_at_ts: number;
    matches: Match[];
    positions: FixturePosition[];
    provenance: ProvenanceRecord[];
}

/**
 * Replay client backed by a FixtureData object. Every getter returns fresh
 * arrays (and fresh position objects) so callers cannot mutate the fixture
 * held by the client.
 */
export class FixtureClient implements PredictionSource {
    readonly mode: SourceMode = "fixture";

    private readonly data: FixtureData;

    constructor(data: FixtureData) {
        this.data = data;
    }

    /** Fixture positions with sizeCents parsed from decimal string to bigint. */
    async getPositions(): Promise<Position[]> {
        return this.data.positions.map((position) => ({
            ...position,
            sizeCents: BigInt(position.sizeCents),
        }));
    }

    /** Copy of the fixture match list. */
    async getMatches(): Promise<Match[]> {
        return this.data.matches.map((match) => ({ ...match }));
    }

    /** Copy of the fixture provenance chain. */
    async getProvenance(): Promise<ProvenanceRecord[]> {
        return this.data.provenance.map((record) => ({ ...record }));
    }

    /** Fixture label for the UI "fixture data" badge. */
    getLabel(): string {
        return this.data.label;
    }
}

const FIXTURE_KEY_FRAGMENT = "slate-soccer-3matches";
const FIXTURE_SCHEMA_VERSION = 1;

/**
 * Loads the default demo fixture (slate-soccer-3matches) from sideline/fixtures/
 * with Vite's eager import.meta.glob, so the slate ships inside the bundle and
 * the demo makes zero network calls. Throws a descriptive error when no fixture
 * key matches, or when the JSON is not schema_version 1 with matches, positions
 * and provenance arrays plus a string label.
 */
export async function loadDefaultFixture(): Promise<FixtureClient> {
    const modules: Record<string, unknown> = import.meta.glob("../../fixtures/*.json", {
        eager: true,
    });
    const entry = Object.entries(modules).find(([key]) =>
        key.includes(FIXTURE_KEY_FRAGMENT)
    );
    if (!entry) {
        throw new Error(
            `loadDefaultFixture: no fixture file matching "${FIXTURE_KEY_FRAGMENT}" under sideline/fixtures/`
        );
    }
    const [fixtureKey, moduleValue] = entry;
    if (
        typeof moduleValue !== "object" ||
        moduleValue === null ||
        !("default" in moduleValue)
    ) {
        throw new Error(
            `loadDefaultFixture: fixture "${fixtureKey}" has no JSON default export`
        );
    }
    const raw = moduleValue.default;
    if (typeof raw !== "object" || raw === null) {
        throw new Error(`loadDefaultFixture: fixture "${fixtureKey}" must export an object`);
    }
    const data = raw as Record<string, unknown>;
    if (data.schema_version !== FIXTURE_SCHEMA_VERSION) {
        throw new Error(
            `loadDefaultFixture: fixture "${fixtureKey}" has schema_version ${String(data.schema_version)}, expected ${FIXTURE_SCHEMA_VERSION}`
        );
    }
    if (!Array.isArray(data.matches)) {
        throw new Error(`loadDefaultFixture: fixture "${fixtureKey}" matches must be an array`);
    }
    if (!Array.isArray(data.positions)) {
        throw new Error(`loadDefaultFixture: fixture "${fixtureKey}" positions must be an array`);
    }
    if (!Array.isArray(data.provenance)) {
        throw new Error(`loadDefaultFixture: fixture "${fixtureKey}" provenance must be an array`);
    }
    if (typeof data.label !== "string") {
        throw new Error(`loadDefaultFixture: fixture "${fixtureKey}" label must be a string`);
    }
    return new FixtureClient(data as unknown as FixtureData);
}
