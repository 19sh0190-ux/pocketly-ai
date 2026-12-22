// Pocketly AI configuration.
//
// Recommended: set proxyUrl to your deployed proxy (see worker/worker.js).
// The Gemini API key then lives only in the proxy's secret store, never here.
//
// Fallback: leave proxyUrl empty and paste a key in apiKey (visible to anyone).
window.POCKETLY_AI_CONFIG = {
  proxyUrl: "https://pocketly-ai-proxy.pocketly19sh0190.workers.dev",
  apiKey: "",
  model: "gemini-3.1-flash-lite",
  fallbackModels: ["gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-3.5-flash-lite"],
  appUrl: "https://19sh0190-ux.github.io/pocketly.ai/",
  websiteUrl: "https://19sh0190-ux.github.io/pocketly-website.ai/"
};
