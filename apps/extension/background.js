// DIA Companion — Background Service Worker (Manifest V3)
// Detects active signed-in usernames on LeetCode, Codeforces, CodeChef, and GeeksforGeeks
// and syncs them + official Accepted (AC) submissions to the active DIA API origin.

const DEFAULT_API_BASE = "https://dia-api-7lpq.onrender.com";

async function resolveApiBase(explicitBase) {
  if (explicitBase && /^https?:\/\/(127\.0\.0\.1|localhost|dia-api-7lpq\.onrender\.com)/i.test(explicitBase)) {
    return explicitBase.replace(/\/$/, "");
  }
  const stored = await chrome.storage.local.get(["diaApiBase"]);
  if (stored?.diaApiBase) return String(stored.diaApiBase).replace(/\/$/, "");
  return DEFAULT_API_BASE;
}
const NATIVE_HOST_NAME = "com.dia.kernel";

function callNativeKernel(payload) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, payload, (response) => {
        const err = chrome.runtime.lastError;
        if (err) {
          resolve({
            ok: false,
            error: err.message || "Native host unavailable",
            extensionId: chrome.runtime.id,
          });
          return;
        }
        resolve({
          ...(response || { ok: false, error: "Empty response from native kernel host" }),
          extensionId: chrome.runtime.id,
        });
      });
    } catch (e) {
      resolve({
        ok: false,
        error: String(e),
        extensionId: chrome.runtime.id,
      });
    }
  });
}

async function detectLeetCodeHandle() {
  try {
    const res = await fetch("https://leetcode.com/graphql", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "query globalData { userStatus { isSignedIn username } }",
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const st = data?.data?.userStatus;
    if (st?.isSignedIn && st?.username) {
      return { platform: "leetcode", handle: st.username };
    }
  } catch {
    // Not signed in or unreachable
  }
  return null;
}

async function detectCodeforcesHandle() {
  try {
    const res = await fetch("https://codeforces.com/", { credentials: "include" });
    if (!res.ok) return null;
    const html = await res.text();
    // Only match when a logout link is present (proves active login)
    if (!html.includes("/logout")) return null;
    const m = html.match(/href="\/profile\/([^"/?#]+)"/);
    if (m && m[1]) {
      return { platform: "codeforces", handle: decodeURIComponent(m[1]) };
    }
  } catch {
    // Ignore
  }
  return null;
}

async function detectCodeChefHandle() {
  try {
    const res = await fetch("https://www.codechef.com/", { credentials: "include" });
    if (!res.ok) return null;
    const html = await res.text();
    const mJson =
      html.match(/"username"\s*:\s*"([A-Za-z0-9_.-]{2,40})"/) ||
      (html.includes("logout") && html.match(/href="\/users\/([A-Za-z0-9_.-]{2,40})"/));
    if (mJson && mJson[1] && mJson[1] !== "login") {
      return { platform: "codechef", handle: mJson[1] };
    }
  } catch {
    // Ignore
  }
  return null;
}

async function detectGfgHandle() {
  try {
    const res = await fetch("https://auth.geeksforgeeks.org/user-info/", {
      credentials: "include",
    });
    if (res.ok) {
      const json = await res.json();
      const handle =
        json?.data?.user_handle || json?.user_handle || json?.handle || json?.data?.handle;
      if (handle) {
        return { platform: "gfg", handle: String(handle) };
      }
    }
  } catch {
    // Fallback to main page inspection
  }

  try {
    const res = await fetch("https://www.geeksforgeeks.org/", { credentials: "include" });
    if (!res.ok) return null;
    const html = await res.text();
    const m =
      html.match(/"userHandle"\s*:\s*"([A-Za-z0-9_.-]{2,50})"/) ||
      html.match(/geeksforgeeks\.org\/user\/([A-Za-z0-9_.-]{2,50})\/?/);
    if (m && m[1]) {
      return { platform: "gfg", handle: m[1] };
    }
  } catch {
    // Ignore
  }
  return null;
}

async function detectAllSignedInAccounts() {
  const checks = await Promise.all([
    detectLeetCodeHandle(),
    detectCodeforcesHandle(),
    detectCodeChefHandle(),
    detectGfgHandle(),
  ]);
  return checks.filter(Boolean);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.action === "saveDiaToken" && message.diaToken) {
    const update = { diaToken: message.diaToken };
    if (message.apiBase) update.diaApiBase = message.apiBase;
    chrome.storage.local.set(update, () => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message?.action === "prepareJudgeSubmit" && message.payload) {
    (async () => {
      try {
        const { targetUrl, platform, language, sourceCode, autoSubmit } = message.payload;
        await chrome.storage.local.set({
          dia_pending_submit: {
            targetUrl,
            platform,
            language,
            sourceCode,
            autoSubmit: Boolean(autoSubmit),
            createdAt: Date.now(),
          },
        });
        await chrome.tabs.create({ url: targetUrl, active: true });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    })();
    return true;
  }

  if (message?.action === "detectAndSyncAll") {
    (async () => {
      try {
        let token = message.diaToken;
        if (!token) {
          const stored = await chrome.storage.local.get(["diaToken"]);
          token = stored.diaToken;
        }
        if (!token) {
          sendResponse({
            ok: false,
            error: "Sign in to DIA at http://localhost:3001 first so your accounts can be linked.",
          });
          return;
        }
        const apiBase = await resolveApiBase(message.apiBase);
        await chrome.storage.local.set({ diaToken: token, diaApiBase: apiBase });

        const detected = await detectAllSignedInAccounts();
        if (detected.length === 0) {
          sendResponse({
            ok: false,
            detected: [],
            error:
              "No active signed-in session detected on LeetCode, Codeforces, CodeChef, or GFG in this browser. Log in to at least one site in another tab and click again!",
          });
          return;
        }

        const apiRes = await fetch(`${apiBase}/api/v1/platforms/extension-sync`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ accounts: detected }),
        });

        if (!apiRes.ok) {
          const errBody = await apiRes.json().catch(() => ({}));
          sendResponse({
            ok: false,
            detected,
            error: errBody.detail || `DIA API returned ${apiRes.status}`,
          });
          return;
        }

        const synced = await apiRes.json();
        sendResponse({ ok: true, detected, synced });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || "Sync failed" });
      }
    })();
    return true;
  }

  if (message?.action === "nativeKernelHealth") {
    callNativeKernel({ type: "health" }).then(sendResponse);
    return true;
  }

  if (message?.action === "nativeKernelRun" && message.payload) {
    const { language, source_code, stdin } = message.payload;
    if (typeof language !== "string" || typeof source_code !== "string") {
      sendResponse({ ok: false, error: "Invalid nativeKernelRun payload" });
      return false;
    }
    if (new TextEncoder().encode(source_code).length > 65536) {
      sendResponse({ ok: false, error: "Source code exceeds 64KB limit." });
      return false;
    }
    callNativeKernel({
      type: "run",
      language,
      source_code,
      stdin: typeof stdin === "string" ? stdin : "",
    }).then(sendResponse);
    return true;
  }

  if (message?.action === "syncAcceptedSolve") {
    (async () => {
      try {
        const stored = await chrome.storage.local.get(["diaToken"]);
        const token = stored.diaToken;
        if (!token) {
          sendResponse({ ok: false, error: "No DIA token stored" });
          return;
        }
        const apiBase = await resolveApiBase();
        const apiRes = await fetch(`${apiBase}/api/v1/platforms/extension-ac-sync`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(message.payload),
        });
        const data = await apiRes.json().catch(() => ({}));
        sendResponse({ ok: apiRes.ok, data });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || "AC sync failed" });
      }
    })();
    return true;
  }
});
