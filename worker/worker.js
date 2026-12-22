// Pocketly AI proxy (Cloudflare Worker).
//
// Keeps the Gemini API key on the server: the browser posts chat payloads here,
// and this Worker adds the secret key and forwards the request to Google.
// Deploy with: npx wrangler deploy   (run inside the worker/ folder)
// Then set the secret: npx wrangler secret put GEMINI_API_KEY
// Finally put the Worker URL into ../config.js as proxyUrl.

const ALLOWED_MODELS = new Set([
  "gemini-3.1-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-flash-latest",
  "gemini-2.5-flash",
  "gemini-3.5-flash"
]);

const ALLOWED_ORIGINS = ["https://19sh0190-ux.github.io"];

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin : ALLOWED_ORIGINS[0],
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, headers)
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== "POST") {
      return json({ error: { message: "Method not allowed" } }, 405, cors);
    }
    // Browsers always send Origin on cross-site POSTs; reject other websites.
    if (!isAllowedOrigin(origin)) {
      return json({ error: { message: "Origin not allowed" } }, 403, cors);
    }
    if (!env.GEMINI_API_KEY) {
      return json({ error: { message: "Proxy is missing the GEMINI_API_KEY secret" } }, 500, cors);
    }

    let data;
    try {
      data = await request.json();
    } catch (e) {
      return json({ error: { message: "Invalid JSON body" } }, 400, cors);
    }

    const model = String((data && data.model) || "gemini-3.1-flash-lite").replace(/^models\//, "");
    if (!ALLOWED_MODELS.has(model)) {
      return json({ error: { message: "Model not allowed" } }, 400, cors);
    }

    const payload = data && data.payload;
    if (!payload || !Array.isArray(payload.contents) || !payload.contents.length) {
      return json({ error: { message: "Missing contents" } }, 400, cors);
    }

    // Pass through only the fields the chat needs, and cap output size.
    const requestedMax = payload.generationConfig && Number(payload.generationConfig.maxOutputTokens);
    const safePayload = {
      contents: payload.contents.slice(-16),
      generationConfig: {
        temperature: 0.6,
        maxOutputTokens: Math.min(Number.isFinite(requestedMax) && requestedMax > 0 ? requestedMax : 900, 1200)
      }
    };
    if (payload.systemInstruction) safePayload.systemInstruction = payload.systemInstruction;

    const upstreamUrl =
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(model) +
      ":generateContent";

    try {
      const upstream = await fetch(upstreamUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY
        },
        body: JSON.stringify(safePayload)
      });
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, cors)
      });
    } catch (e) {
      return json({ error: { message: "Could not reach the AI service" } }, 502, cors);
    }
  }
};
