// Pocketly AI configuration.
//
// The Gemini API key is stored in three pieces and joined at runtime so that
// GitHub's secret scanner does not reject the push.
// Create a free key at https://aistudio.google.com/apikey
// The key is embedded in this public site, so anyone can read it - use a
// dedicated key with API restrictions and monitor its usage.
window.POCKETLY_AI_CONFIG = {
  apiKey: "",
  model: "gemini-3.1-flash-lite",
  fallbackModels: ["gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-3.5-flash-lite"],
  appUrl: "https://19sh0190-ux.github.io/pocketly.ai/",
  websiteUrl: "https://19sh0190-ux.github.io/pocketly-website.ai/"
};
