(function () {
  "use strict";

  var cfg = window.POCKETLY_AI_CONFIG || {};
  var STORE_KEY = "pocketlyAiChat";
  var THEME_KEY = "pocketlyAiTheme";
  var SYSTEM_PROMPT =
    "You are Pocketly AI, a friendly money assistant inside Pocketly, a free shopping and budgeting app for India. " +
    "Help people compare prices, decode offers (percentage off, buy X get Y, bundles, coupons), understand unit price, " +
    "check no-cost EMI and subscription costs, and plan monthly budgets. " +
    "Keep answers short and practical, use Indian rupees (₹) and Indian examples (kirana stores, Flipkart/Amazon/Blinkit-style offers, UPI) when useful. " +
    "Show the quick maths when comparing deals. Use plain text with simple markdown: short paragraphs, bullet lists, and bold for key numbers. " +
    "Do not use tables or headings longer than a few words. " +
    "Never ask for card numbers, OTPs, passwords or bank details, and remind the user to double-check prices and offer terms before paying. " +
    "If a question is not about money or shopping, answer briefly and steer back to spending wisely.";

  function $(id) { return document.getElementById(id); }

  var els = {
    chatLog: $("chatLog"),
    composer: $("composer"),
    input: $("promptInput"),
    send: $("sendButton"),
    clear: $("clearChat"),
    status: $("chatStatus"),
    notice: $("keyNotice"),
    suggestions: $("suggestions"),
    theme: $("themeToggle"),
    toast: $("toast"),
    appLink: $("appLink"),
    websiteLink: $("websiteLink"),
    footerWebsite: $("footerWebsiteLink")
  };

  if (cfg.appUrl && els.appLink) els.appLink.href = cfg.appUrl;
  if (cfg.websiteUrl && els.websiteLink) els.websiteLink.href = cfg.websiteUrl;
  if (cfg.websiteUrl && els.footerWebsite) els.footerWebsite.href = cfg.websiteUrl;

  // ---------- Theme ----------
  function currentTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  }
  if (els.theme) {
    els.theme.addEventListener("click", function () {
      applyTheme(currentTheme() === "dark" ? "light" : "dark");
    });
  }

  // ---------- Toast ----------
  var toastTimer = null;
  function toast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove("visible"); }, 2600);
  }

  // ---------- Safe markdown-lite rendering ----------
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function inline(text) {
    var out = escapeHtml(text);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    out = out.replace(/(^|[\s(])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, label, url) {
      return '<a href="' + url + '" target="_blank" rel="noopener">' + label + "</a>";
    });
    return out;
  }
  function renderMarkdown(source) {
    var lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
    var html = "";
    var listType = null;
    var inCode = false;
    var codeLines = [];
    var para = [];

    function flushPara() {
      if (!para.length) return;
      html += "<p>" + para.map(inline).join("<br>") + "</p>";
      para = [];
    }
    function closeList() {
      if (listType) { html += "</" + listType + ">"; listType = null; }
    }

    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i];
      var line = raw.trim();

      if (/^```/.test(line)) {
        if (inCode) {
          html += "<pre><code>" + escapeHtml(codeLines.join("\n")) + "</code></pre>";
          codeLines = [];
          inCode = false;
        } else {
          flushPara(); closeList();
          inCode = true;
        }
        continue;
      }
      if (inCode) { codeLines.push(raw); continue; }

      if (!line) { flushPara(); closeList(); continue; }

      var heading = line.match(/^(#{1,4})\s+(.*)$/);
      if (heading) {
        flushPara(); closeList();
        var level = Math.min(heading[1].length + 2, 5);
        html += '<div class="md-h" role="heading" aria-level="' + level + '">' + inline(heading[2]) + "</div>";
        continue;
      }

      var ul = line.match(/^[-*•]\s+(.*)$/);
      var ol = line.match(/^\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        var want = ul ? "ul" : "ol";
        if (listType !== want) { closeList(); listType = want; html += "<" + want + ">"; }
        html += "<li>" + inline((ul || ol)[1]) + "</li>";
        continue;
      }
      if (listType) closeList();
      para.push(line);
    }
    if (inCode) html += "<pre><code>" + escapeHtml(codeLines.join("\n")) + "</code></pre>";
    flushPara(); closeList();
    return html || "<p></p>";
  }

  // ---------- State ----------
  var messages = [];
  var busy = false;
  var history = [];

  function loadMessages() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (m) {
        return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
      }).slice(-40);
    } catch (e) { return []; }
  }
  function saveMessages() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(messages.slice(-40))); } catch (e) {}
  }
  // Gemini uses "model" for the assistant role.
  function toApiRole(role) { return role === "assistant" ? "model" : "user"; }

  function scrollToBottom() {
    if (els.chatLog) els.chatLog.scrollTop = els.chatLog.scrollHeight;
  }

  function addBubble(role, content, extraClass) {
    var wrap = document.createElement("div");
    wrap.className = "msg " + role + (extraClass ? " " + extraClass : "");
    var bubble = document.createElement("div");
    bubble.className = "bubble";
    if (role === "user") bubble.textContent = content;
    else bubble.innerHTML = renderMarkdown(content);
    wrap.appendChild(bubble);
    els.chatLog.appendChild(wrap);
    scrollToBottom();
    return { wrap: wrap, bubble: bubble };
  }

  function typingBubble() {
    var wrap = document.createElement("div");
    wrap.className = "msg assistant";
    var bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.innerHTML = '<span class="typing" aria-label="Pocketly AI is typing"><i></i><i></i><i></i></span>';
    wrap.appendChild(bubble);
    els.chatLog.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  function renderAll() {
    if (!els.chatLog) return;
    els.chatLog.innerHTML = "";
    if (!messages.length) {
      var hello = document.createElement("div");
      hello.className = "msg assistant";
      var b = document.createElement("div");
      b.className = "bubble";
      b.innerHTML = renderMarkdown(
        "Hi! I'm **Pocketly AI**. Ask me anything about prices, offers, EMI, subscriptions or your monthly budget — or tap one of the ideas below to start."
      );
      hello.appendChild(b);
      els.chatLog.appendChild(hello);
    } else {
      messages.forEach(function (m) { addBubble(m.role, m.content); });
    }
    scrollToBottom();
  }

  // ---------- Gemini API ----------
  // Preferred mode: hide the key behind a small serverless proxy (cfg.proxyUrl).
  // Fallback mode: a key pasted into config.js (dev / personal use only).
  function proxyUrl() {
    var u = typeof cfg.proxyUrl === "string" ? cfg.proxyUrl.trim() : "";
    return /^https:\/\/\S+$/.test(u) ? u : "";
  }
  function hasKey() {
    if (proxyUrl()) return true;
    return typeof cfg.apiKey === "string" && cfg.apiKey.trim().length > 10 && cfg.apiKey.indexOf("PASTE_") !== 0;
  }

  function refreshKeyState() {
    var ok = hasKey();
    if (els.notice) els.notice.hidden = ok;
    if (els.send) els.send.disabled = !ok || busy;
    if (els.input) els.input.disabled = !ok;
    if (els.status) els.status.textContent = ok ? "Ready when you are" : "AI service is not configured yet";
  }

  function friendlyError(status, detail) {
    if (status === 400 && /API_KEY_INVALID|API key not valid/i.test(detail)) return "The AI service key looks invalid. Update the proxy secret and try again.";
    if (status === 400 || status === 404) return "The AI model could not be reached (" + (detail || "bad request") + "). Please try again in a moment.";
    if (status === 403) return "This AI key doesn't have permission for that model, or the service isn't enabled for it.";
    if (status === 429) return "The free AI limit is busy right now. Wait a minute and try again.";
    if (status >= 500) return "The AI service is having a moment. Please try again in a few seconds.";
    return "Couldn't get an answer (" + (detail || "network error") + "). Check your internet connection and try again.";
  }

  // Primary model from config, then fallbacks if a model is retired, busy or over quota.
  var FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-flash-lite-latest", "gemini-2.5-flash-lite", "gemini-3.5-flash-lite"];
  function modelChain() {
    var primary = (cfg.model || "gemini-3.1-flash-lite").replace(/^models\//, "");
    var list = [primary];
    if (Array.isArray(cfg.fallbackModels)) list = list.concat(cfg.fallbackModels);
    else list = list.concat(FALLBACK_MODELS);
    var seen = {};
    return list.map(function (m) { return String(m || "").replace(/^models\//, "").trim(); }).filter(function (m) {
      if (!m || seen[m]) return false;
      seen[m] = true;
      return true;
    });
  }

  function requestModel(model, body) {
    var proxy = proxyUrl();
    var url, headers, payload;
    if (proxy) {
      url = proxy;
      headers = { "Content-Type": "application/json" };
      payload = { model: model, payload: body };
    } else {
      url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
      headers = { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey.trim() };
      payload = body;
    }
    return fetch(url, {
      method: "POST",
      headers: headers,
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (raw) {
        var data = null;
        try { data = JSON.parse(raw); } catch (e) {}
        if (!res.ok) {
          var msg = data && data.error && data.error.message ? data.error.message : raw;
          var err = new Error(friendlyError(res.status, msg));
          err.status = res.status;
          err.retryable = res.status === 404 || res.status === 429 || res.status >= 500 || /high demand|overloaded|not found|no longer available/i.test(msg);
          throw err;
        }
        var cand = data && data.candidates && data.candidates[0];
        var parts = cand && cand.content && cand.content.parts;
        var textOut = parts ? parts.map(function (p) { return p.text || ""; }).join("").trim() : "";
        if (!textOut) {
          if (cand && cand.finishReason === "SAFETY") throw new Error("I can't help with that one. Try asking about a product, offer or budget instead.");
          if (data && data.promptFeedback && data.promptFeedback.blockReason) throw new Error("I can't help with that one. Try asking about a product, offer or budget instead.");
          throw new Error("The AI returned an empty answer. Please try rephrasing your question.");
        }
        return textOut;
      });
    });
  }

  function callGemini(text) {
    var contents = history.slice(-16).map(function (m) {
      return { role: toApiRole(m.role), parts: [{ text: m.content }] };
    });
    var body = {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: contents,
      generationConfig: { temperature: 0.6, maxOutputTokens: 900 }
    };
    var models = modelChain();
    var lastErr = null;
    function attempt(i) {
      if (i >= models.length) return Promise.reject(lastErr || new Error("No AI model is available right now."));
      return requestModel(models[i], body).catch(function (err) {
        lastErr = err;
        if (err && err.retryable && i + 1 < models.length) return attempt(i + 1);
        throw err;
      });
    }
    return attempt(0);
  }

  // ---------- Send flow ----------
  function send(text) {
    var prompt = String(text || "").trim();
    if (!prompt || busy) return;
    if (!hasKey()) { toast("Add your Gemini API key in config.js first"); return; }

    busy = true;
    refreshKeyState();
    if (els.input) { els.input.value = ""; els.input.style.height = "auto"; }

    messages.push({ role: "user", content: prompt });
    addBubble("user", prompt);
    saveMessages();

    history.push({ role: "user", content: prompt });
    var typing = typingBubble();

    callGemini(prompt).then(function (answer) {
      typing.remove();
      history.push({ role: "assistant", content: answer });
      messages.push({ role: "assistant", content: answer });
      addBubble("assistant", answer);
      saveMessages();
    }).catch(function (err) {
      typing.remove();
      history.pop();
      var message = err && err.message ? err.message : "Something went wrong. Please try again.";
      var bubble = addBubble("assistant", message, "error");
      bubble.wrap.setAttribute("role", "alert");
      // Keep the failed question on screen, but drop it from API history so a retry starts clean.
      messages.pop();
      saveMessages();
      if (els.input && !els.input.value) els.input.value = prompt;
    }).then(function () {
      busy = false;
      refreshKeyState();
      scrollToBottom();
      if (els.input && window.matchMedia("(min-width: 700px)").matches) els.input.focus();
    });
  }

  // ---------- Events ----------
  if (els.composer) {
    els.composer.addEventListener("submit", function (e) {
      e.preventDefault();
      send(els.input ? els.input.value : "");
    });
  }
  if (els.input) {
    els.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        send(els.input.value);
      }
    });
    els.input.addEventListener("input", function () {
      els.input.style.height = "auto";
      els.input.style.height = Math.min(els.input.scrollHeight, 160) + "px";
    });
  }
  if (els.clear) {
    els.clear.addEventListener("click", function () {
      if (busy) return;
      messages = [];
      history = [];
      saveMessages();
      renderAll();
      toast("New chat started");
      if (els.input && !els.input.disabled) els.input.focus();
    });
  }
  if (els.suggestions) {
    els.suggestions.addEventListener("click", function (e) {
      var chip = e.target.closest ? e.target.closest(".chip") : null;
      if (!chip) return;
      var prompt = chip.getAttribute("data-prompt") || chip.textContent;
      if (!hasKey()) {
        toast("Add your Gemini API key in config.js first");
        return;
      }
      if (els.input && !els.input.disabled) els.input.value = prompt;
      send(prompt);
    });
  }

  // ---------- Boot ----------
  messages = loadMessages();
  history = messages.slice(-16).map(function (m) { return { role: m.role, content: m.content }; });
  // The API requires the first history turn to come from the user.
  while (history.length && history[0].role !== "user") history.shift();
  renderAll();
  refreshKeyState();
})();
