import type { IncomingMessage, ServerResponse } from "node:http";

const POLYMARKET_GAMMA_BASE = "https://gamma-api.polymarket.com";

const ALLOWED_PATH_PATTERNS = [/^\/events$/, /^\/markets$/];

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
}

export function isAllowedPolymarketPath(path: string): boolean {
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
    if (!targetPath || !isAllowedPolymarketPath(targetPath)) {
        sendJson(res, 403, { error: "Unsupported or disallowed polymarket path" });
        return;
    }

    const upstreamParams = new URLSearchParams();
    requestUrl.searchParams.forEach((value, key) => {
        if (key !== "path") {
            upstreamParams.set(key, value);
        }
    });
    const qs = upstreamParams.toString();
    const upstreamUrl = `${POLYMARKET_GAMMA_BASE}${targetPath}${qs ? `?${qs}` : ""}`;

    try {
        const upstream = await fetch(upstreamUrl, {
            method: "GET",
            headers: { Accept: "application/json" },
        });
        const text = await upstream.text();
        res.statusCode = upstream.status;
        res.setHeader("Content-Type", "application/json");
        if (upstream.ok) {
            res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=30");
        }
        res.end(text);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, 502, { error: `Upstream Polymarket error: ${message}` });
    }
}
