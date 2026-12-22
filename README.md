# Pocketly AI

The AI add-on for [Pocketly](https://19sh0190-ux.github.io/pocketly-website.ai/) — a standalone chat website powered by Google Gemini.

**Live site:** https://19sh0190-ux.github.io/pocketly-ai/

## What it does

- Chat assistant for shopping and money questions: unit prices, offers (buy X get Y, percentage off, bundles), no-cost EMI, subscriptions, monthly budgets.
- Short, practical answers in Indian rupees with simple markdown (bold, lists, code).
- Light/dark theme toggle that follows the phone's setting by default.
- Chat history and theme are stored only on the device (`localStorage`); nothing is sent anywhere except the AI proxy.
- Chat is capped to the last 40 messages and sends the last 16 as context.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page markup |
| `styles.css` | Emerald Ledger styling (light + dark) |
| `app.js` | Chat logic, markdown rendering, API call |
| `config.js` | Proxy URL and model settings |
| `worker/worker.js` | Cloudflare Worker that hides the Gemini API key |
| `worker/wrangler.toml` | Worker deploy config |
| `icon.svg` | Pocketly icon |

## Architecture (key hidden)

```
browser (Pocketly AI)  ->  Cloudflare Worker (pocketly-ai-proxy)  ->  Google Gemini API
                              ^ holds GEMINI_API_KEY as a secret
```

The browser never sees the API key. The Worker only accepts POSTs from the
Pocketly origins (`https://19sh0190-ux.github.io`, plus localhost for dev),
only allows a short list of Gemini models, and caps output tokens.

## Deploy the proxy (one time)

1. Create a free Cloudflare account at https://dash.cloudflare.com/sign-up (no card needed).
2. In this folder run:

```powershell
cd worker
npx wrangler login
npx wrangler deploy
npx wrangler secret put GEMINI_API_KEY
```

   Paste your Gemini key when asked for the secret. `wrangler deploy` prints the
   Worker URL, for example `https://pocketly-ai-proxy.<your-subdomain>.workers.dev`.
3. Put that URL in `config.js`:

```js
proxyUrl: "https://pocketly-ai-proxy.<your-subdomain>.workers.dev",
```

4. Commit and push to `main`; the GitHub Action redeploys the site in about a minute.

To rotate the key later: `npx wrangler secret put GEMINI_API_KEY` with the new key.
To change allowed origins or models, edit `worker/worker.js` and run `npx wrangler deploy` again.

## Local fallback (no proxy)

Leave `proxyUrl` empty and paste a key into `apiKey` in `config.js`. That key is
served publicly to every visitor, so only use it for personal testing.

## Run locally

```powershell
npx serve .
```

Then open the printed URL. The Worker allows `http://localhost:*` origins.

## Model

`config.js` uses `gemini-3.1-flash-lite`. If a model is retired or busy, the app
automatically falls back through `gemini-flash-lite-latest`, `gemini-2.5-flash-lite`
and `gemini-3.5-flash-lite`. Models must also be listed in `ALLOWED_MODELS` in
`worker/worker.js`.

## Privacy

- Conversation text goes from the browser to your Worker, which forwards it to
  `generativelanguage.googleapis.com`.
- History and theme stay in the browser's `localStorage`.
- No accounts, analytics or trackers.
