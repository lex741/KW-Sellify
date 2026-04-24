import http from "node:http";
import https from "node:https";
import { URL } from "node:url";

function isPlainObject(x) {
    return x !== null && typeof x === "object" && !Array.isArray(x);
}

function normalizeHeaders(h) {
    const out = {};
    if (!h) return out;
    for (const [k, v] of Object.entries(h)) {
        if (v === undefined || v === null) continue;
        out[String(k)] = String(v);
    }
    return out;
}

async function nodeRequestJson(url, options = {}) {
    const u = new URL(url);
    const lib = u.protocol === "https:" ? https : http;

    const method = String(options.method || "GET").toUpperCase();
    const headers = normalizeHeaders(options.headers);
    let body = options.body;

    if (isPlainObject(body) || Array.isArray(body)) {
        body = JSON.stringify(body);
        if (!headers["Content-Type"] && !headers["content-type"]) {
            headers["Content-Type"] = "application/json";
        }
    }

    if (typeof body === "string" || Buffer.isBuffer(body)) {
        headers["Content-Length"] = String(Buffer.byteLength(body));
    }

    const reqOptions = {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port,
        path: `${u.pathname}${u.search}`,
        method,
        headers,
        timeout: Number(options.timeoutMs || 15000),
    };

    return await new Promise((resolve, reject) => {
        const req = lib.request(reqOptions, (res) => {
            const chunks = [];
            res.on("data", (c) => chunks.push(c));
            res.on("end", () => {
                const raw = Buffer.concat(chunks).toString("utf8");
                const status = res.statusCode || 0;

                let json = null;
                try {
                    json = raw ? JSON.parse(raw) : null;
                } catch {
                    json = null;
                }

                if (status < 200 || status >= 300) {
                    const err = new Error(`HTTP ${status}`);
                    err.status = status;
                    err.body = json;
                    err.raw = raw;
                    return reject(err);
                }

                resolve(json);
            });
        });

        req.on("timeout", () => {
            req.destroy(new Error("Request timeout"));
        });
        req.on("error", reject);

        if (body !== undefined && body !== null) req.write(body);
        req.end();
    });
}

export async function fetchJson(url, options = {}) {
    if (typeof globalThis.fetch === "function") {
        const res = await globalThis.fetch(url, {
            method: options.method,
            headers: options.headers,
            body:
                options.body && (isPlainObject(options.body) || Array.isArray(options.body))
                    ? JSON.stringify(options.body)
                    : options.body,
        });

        let json = null;
        try {
            json = await res.json();
        } catch {
            json = null;
        }

        if (!res.ok) {
            const err = new Error(`HTTP ${res.status}`);
            err.status = res.status;
            err.body = json;
            throw err;
        }

        return json;
    }

    return await nodeRequestJson(url, options);
}