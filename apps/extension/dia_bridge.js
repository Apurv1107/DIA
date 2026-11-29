// Content script injected ONLY on DIA localhost (:3001 / :3000).
// Bridges 1-Click Account Sync between the Next.js UI and the Chrome/Edge background worker.

(function () {
  document.documentElement.dataset.diaCompanion = "installed";
  window.dispatchEvent(new CustomEvent("dia-companion-ready"));

  // Keep extension's stored DIA JWT fresh whenever user logs into DIA
  const existingToken = window.localStorage.getItem("dia_token");
  if (existingToken) {
    chrome.runtime.sendMessage({ action: "saveDiaToken", diaToken: existingToken });
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.data?.type === "DIA_PING_COMPANION") {
      window.postMessage({ type: "DIA_PONG_COMPANION", version: "3.0.0" }, window.location.origin);
      return;
    }

    if (event.data?.type === "DIA_ONE_CLICK_SYNC_REQUEST") {
      const diaToken = window.localStorage.getItem("dia_token");
      chrome.runtime.sendMessage(
        { action: "detectAndSyncAll", diaToken },
        (response) => {
          window.postMessage(
            {
              type: "DIA_ONE_CLICK_SYNC_RESULT",
              ...(response || { ok: false, error: "Extension worker did not respond" }),
            },
            window.location.origin
          );
        }
      );
    }
  });
})();
