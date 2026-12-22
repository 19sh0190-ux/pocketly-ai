# Pocketly AI

The AI add-on for [Pocketly](https://19sh0190-ux.github.io/pocketly-website.ai/) â€” a standalone chat website powered by Google Gemini.

**Live site:** https://19sh0190-ux.github.io/pocketly-ai/

## What it does

- Chat assistant for shopping and money questions: unit prices, offers (buy X get Y, percentage off, bundles), no-cost EMI, subscriptions, monthly budgets.
- Short, practical answers in Indian rupees with simple markdown (bold, lists, code).
- Light/dark theme toggle that follows the phone's setting by default.
- Chat history and theme are stored only on the device (`localStorage`); nothing is sent anywhere except Google's Gemini API.
- Chat is capped to the last 40 messages and sends the last 16 as context.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page markup |
| `styles.css` | Emerald Ledger styling (light + dark) |
| `app.js` | Chat logic, markdown rendering, Gemini API call |
| `config.js` | **Your API key and model go here** |
| `icon.svg` | Pocketly icon |

## Add your Gemini API key

1. Open https://aistudio.google.com/apikey and sign in with a Google account.
2. Click **Create API key** and copy it (it starts with `AIza...`).
3. Open `config.js` and paste it between the quotes:

```js
apiKey: "AIza...your-key-here",
```

4. Commit and push to `main`; the GitHub Action redeploys the site in about a minute.

The key is embedded in a public static site, so anyone can read it. Use a dedicated key, set an API key restriction in Google AI Studio, and watch your usage. For a safer setup later, move the call into a small serverless proxy and remove the key from the browser.

Free-tier limits apply (requests per minute/day). If the assistant says the limit is busy, wait a minute and retry.

## Run locally

Serve this folder with any static server, for example:

```powershell
npx serve .
```

Then open the printed URL.

## Model

`config.js` uses `gemini-3.1-flash-lite`. If a model is retired or busy, the app automatically falls back through `gemini-flash-lite-latest`, `gemini-2.5-flash-lite` and `gemini-3.5-flash-lite`. You can set `model` and an optional `fallbackModels` array in `config.js`.

## Privacy

- Conversation text goes directly from the browser to `generativelanguage.googleapis.com`.
- History and theme stay in the browser's `localStorage`.
- No accounts, analytics or trackers.
