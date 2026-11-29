const syncBtn = document.getElementById("syncBtn");
const statusEl = document.getElementById("status");

syncBtn.addEventListener("click", () => {
  syncBtn.disabled = true;
  syncBtn.textContent = "Detecting Signed-In Accounts...";
  statusEl.className = "";
  statusEl.textContent = "";

  chrome.runtime.sendMessage({ action: "detectAndSyncAll" }, (res) => {
    syncBtn.disabled = false;
    syncBtn.textContent = "⚡ 1-Click Connect My Accounts";

    if (!res || !res.ok) {
      statusEl.className = "err";
      statusEl.textContent = res?.error || "Could not connect to DIA.";
      return;
    }

    const names = (res.synced || [])
      .map((c) => `${c.platform.toUpperCase()} (@${c.handle})`)
      .join(", ");
    statusEl.className = "ok";
    statusEl.textContent = `✓ Verified & Connected: ${names}`;
  });
});
