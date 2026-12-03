import type { IncomingMessage, ServerResponse } from "node:http";

const HELIUS_DEVNET_BASE = "https://devnet.helius-rpc.com/";
const FALLBACK_DEVNET_RPC = "https://api.devnet.solana.com";

/**
 * Read-only JSON-RPC methods allowed through the proxy.
 * Halftime never signs or submits user transactions from the browser.
 */
const ALLOWED_METHODS = new Set([
    "getAccountInfo",
    "getBalance",
    "getLatestBlockhash",
    "getMultipleAccounts",
    "getProgramAccounts",
    "getSignaturesForAddress",
    "getSlot",
    "getTokenAccountsByOwner",
    "getTransaction",
    "getAssetsByOwner",
]);

interface JsonRpcRequest {
    jsonrpc?: unknown;
    id?: unknown;
    method?: unknown;
    params?: unknown;
}

function readBody(req: IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        req.on("error", reject);
    });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
}

export default async function handler(
    req: IncomingMessage,
    res: ServerResponse,
): Promise<void> {
    if (req.method !== "POST") {
        sendJson(res, 405, { error: "Method not allowed" });
        return;
    }

    let body: JsonRpcRequest;
    try {
        const raw = await readBody(req);
        body = JSON.parse(raw) as JsonRpcRequest;
    } catch {
        sendJson(res, 400, { error: "Invalid JSON body" });
        return;
    }

    if (
        body.jsonrpc !== "2.0" ||
        typeof body.method !== "string" ||
        !ALLOWED_METHODS.has(body.method)
    ) {
        sendJson(res, 403, { error: "Unsupported or disallowed RPC method" });
        return;
    }

    const apiKey = process.env.HELIUS_API_KEY?.trim();
    const targetUrl = apiKey
        ? `${HELIUS_DEVNET_BASE}?api-key=${encodeURIComponent(apiKey)}`
        : FALLBACK_DEVNET_RPC;

    try {
        const upstream = await fetch(targetUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                jsonrpc: "2.0",
                id: body.id ?? 1,
                method: body.method,
                params: body.params ?? [],
            }),
        });
        const text = await upstream.text();
        res.statusCode = upstream.status;
        res.setHeader("Content-Type", "application/json");
        res.end(text);
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        sendJson(res, 502, { error: `Upstream RPC error: ${message}` });
    }
}
