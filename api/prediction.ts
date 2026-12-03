import type { IncomingMessage, ServerResponse } from "node:http";

const JUPITER_PREDICTION_BASE = "https://api.jup.ag/prediction/v1";

/**
 * Allowlisted read-only Jupiter Prediction API paths.
 * Halftime never executes trades from the browser.
 */
const ALLOWED_PATH_PATTERNS = [
    /^\/events$/,
    /^\/events\/search$/,
    /^\/events\/scores$/,
    /^\/events\/[A-Za-z0-9_-]+\/markets$/,
    /^\/positions$/,
    /^\/forecast$/,
];

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
}

export function isAllowedPredictionPath(path: string): boolean {
    return ALLOWED_PATH_PATTERNS.some((pattern) => pattern.test(path));
}

export default async function handler(
    req: IncomingMessage,
    res: ServerResponse,
): Promise<void> {
    if (req.method !== "GET") {
        sendJson(res, 405, { error: "Method not allowed" });
        return;
    }

    const requestUrl = new URL(req.url ?? "/", "http://localhost");
    const targetPath = requestUrl.searchParams.get("path") ?? "";
    if (!targetPath || !isAllowedPredictionPath(targetPath)) {
        sendJson(res, 403, { error: "Unsupported or disallowed prediction path" });
        return;
    }

    const upstreamParams = new URLSearchParams();
    requestUrl.searchParams.forEach((value, key) => {
        if (key !== "path") {
            upstreamParams.set(key, value);
        }
    });
    const qs = upstreamParams.toString();
    const upstreamUrl = `${JUPITER_PREDICTION_BASE}${targetPath}${qs ? `?${qs}` : ""}`;

    const headers: Record<string, string> = {
        Accept: "application/json",
    };
    const apiKey = process.env.JUPITER_API_KEY?.trim();
    if (apiKey) {
        headers["x-api-key"] = apiKey;
    }

    try {
        const upstream = await fetch(upstreamUrl, { method: "GET", headers });
        const text = await upstream.text();
        res.statusCode = upstream.status;
        res.setHeader("Content-Type", "application/json");
        if (upstream.ok) {
            res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=20");
        }
        res.end(text);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, 502, { error: `Upstream Jupiter error: ${message}` });
    }
}
