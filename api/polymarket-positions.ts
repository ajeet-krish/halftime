import type { IncomingMessage, ServerResponse } from "node:http";

const POLYMARKET_DATA_BASE = "https://data-api.polymarket.com";
const EVM_ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
}

export function isValidEvmAddress(address: string): boolean {
    return EVM_ADDRESS_PATTERN.test(address);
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
    const user = (requestUrl.searchParams.get("user") ?? "").trim();
    if (!isValidEvmAddress(user)) {
        sendJson(res, 400, { error: "Expected valid 0x EVM address in user param" });
        return;
    }

    const upstreamUrl = `${POLYMARKET_DATA_BASE}/positions?user=${encodeURIComponent(user)}&sizeThreshold=0.01&limit=50`;

    try {
        const upstream = await fetch(upstreamUrl, {
            method: "GET",
            headers: { Accept: "application/json" },
        });
        const text = await upstream.text();
        res.statusCode = upstream.status;
        res.setHeader("Content-Type", "application/json");
        if (upstream.ok) {
            res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=20");
        }
        res.end(text);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, 502, { error: `Upstream Polymarket data error: ${message}` });
    }
}
