import https from "node:https";

export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";

export function requestText(url, { method = "GET", headers = {}, body = null, timeout = 6000 } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const reqHeaders = {
      "User-Agent": USER_AGENT,
      Accept: "application/json, text/html, */*",
      ...(body ? { "Content-Length": Buffer.byteLength(body) } : {}),
      ...headers,
    };

    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method,
        headers: reqHeaders,
        timeout,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode} from ${parsed.hostname}`));
            return;
          }
          resolve(text);
        });
      },
    );

    req.on("timeout", () => {
      req.destroy(new Error(`Request timeout (${timeout}ms) to ${parsed.hostname}`));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

/**
 * Megabox TLS handshakes intermittently stall on some Linux networks while succeeding in ~1.7-2.4s.
 * Hedged parallel attempts return as soon as the first clean response arrives.
 */
export function hedgedRequestText(
  url,
  options = {},
  { deadline = 6500, hedge = 6, attemptTimeout = 3000 } = {},
) {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    let settled = false;
    let failed = 0;
    let launched = 0;
    let lastError = null;
    const maxAttempts = hedge * 2;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(lastError || new Error(`Hedged request deadline (${deadline}ms) exceeded`));
      }
    }, deadline);
    if (typeof timer.unref === "function") timer.unref();

    function launch() {
      launched += 1;
      requestText(url, { ...options, timeout: attemptTimeout })
        .then((text) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(text);
          }
        })
        .catch((err) => {
          failed += 1;
          lastError = err;
          if (!settled && launched < maxAttempts && Date.now() - t0 < deadline - 1500) {
            launch();
          } else if (!settled && failed >= launched) {
            settled = true;
            clearTimeout(timer);
            reject(lastError || new Error("All hedged attempts failed"));
          }
        });
    }

    for (let i = 0; i < hedge; i += 1) {
      launch();
    }
  });
}

export function createHttpClient() {
  return {
    requestText,
    hedgedRequestText,
  };
}
