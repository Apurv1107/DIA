// Content script injected ONLY on authorized DIA web origins.
// Bridges 1-Click Account Sync AND 1-Click Code Editor Judge Submission between DIA UI and Chrome worker.

(function () {
  document.documentElement.dataset.diaCompanion = "installed";
  document.documentElement.dataset.diaExtensionId = chrome.runtime.id;
  window.dispatchEvent(
    new CustomEvent("dia-companion-ready", { detail: { extensionId: chrome.runtime.id } })
  );

  const apiBase =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
      ? "http://localhost:8001"
      : "https://dia-api-7lpq.onrender.com";

  // Keep extension's stored DIA JWT & target API fresh whenever user logs into DIA
  const existingToken = window.localStorage.getItem("dia_token");
  if (existingToken) {
    chrome.runtime.sendMessage({ action: "saveDiaToken", diaToken: existingToken, apiBase });
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin) return;

    if (event.data?.type === "DIA_PING_COMPANION") {
      window.postMessage(
        { type: "DIA_PONG_COMPANION", version: "4.1.0", extensionId: chrome.runtime.id },
        window.location.origin
      );
      return;
    }

    if (event.data?.type === "DIA_NATIVE_KERNEL_HEALTH") {
      const requestId = event.data.requestId || "";
      chrome.runtime.sendMessage({ action: "nativeKernelHealth" }, (response) => {
        window.postMessage(
          {
            type: "DIA_NATIVE_KERNEL_HEALTH_RESULT",
            requestId,
            extensionId: chrome.runtime.id,
            ...(response || { ok: false, error: "Extension worker did not respond" }),
          },
          window.location.origin
        );
      });
      return;
    }

    if (event.data?.type === "DIA_NATIVE_KERNEL_RUN") {
      const requestId = event.data.requestId || "";
      const payload = event.data.payload || {};
      if (typeof payload.source_code !== "string" || typeof payload.language !== "string") {
        return;
      }
      chrome.runtime.sendMessage({ action: "nativeKernelRun", payload }, (response) => {
        window.postMessage(
          {
            type: "DIA_NATIVE_KERNEL_RUN_RESULT",
            requestId,
            ...(response || { ok: false, error: "Extension worker did not respond" }),
          },
          window.location.origin
        );
      });
      return;
    }

    if (event.data?.type === "DIA_ONE_CLICK_SYNC_REQUEST") {
      const diaToken = window.localStorage.getItem("dia_token");
      chrome.runtime.sendMessage(
        { action: "detectAndSyncAll", diaToken, apiBase },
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
      return;
    }

    if (event.data?.type === "DIA_ONE_CLICK_SUBMIT_CODE") {
      const payload = event.data.payload || {};
      if (typeof payload.sourceCode !== "string" || typeof payload.targetUrl !== "string") {
        return;
      }
      chrome.runtime.sendMessage(
        { action: "prepareJudgeSubmit", payload },
        (response) => {
          window.postMessage(
            {
              type: "DIA_ONE_CLICK_SUBMIT_ACK",
              ...(response || { ok: false }),
            },
            window.location.origin
          );
        }
      );
    }
  });
})();
