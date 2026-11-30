// Passive Accepted (AC) Verdict Watcher + 1-Click Code Editor Prefill/Submit Bridge
// Runs on LeetCode, GeeksforGeeks, CodeChef, and Codeforces pages.

(function () {
  let lastSyncedKey = "";

  function detectPlatform() {
    const h = window.location.hostname;
    if (h.includes("leetcode.com")) return "leetcode";
    if (h.includes("geeksforgeeks.org")) return "gfg";
    if (h.includes("codechef.com")) return "codechef";
    if (h.includes("codeforces.com")) return "codeforces";
    return null;
  }

  function extractProblemTitle() {
    const raw = document.title || "";
    return raw
      .replace(/\s*[-|–]\s*(LeetCode|GeeksforGeeks|CodeChef|Codeforces).*$/i, "")
      .trim();
  }

  async function tryConsumePendingSubmit() {
    const platform = detectPlatform();
    if (!platform || !chrome?.storage?.local) return;

    const stored = await chrome.storage.local.get(["dia_pending_submit"]);
    const job = stored?.dia_pending_submit;
    if (!job || job.platform !== platform) return;
    // Expire pending jobs after 2 minutes
    if (Date.now() - Number(job.createdAt || 0) > 120000) {
      await chrome.storage.local.remove(["dia_pending_submit"]);
      return;
    }

    // Stop cleanly if a CAPTCHA / Cloudflare gate is visible — never bypass!
    const bodyText = document.body?.innerText || "";
    if (/verify you are human|cloudflare|captcha/i.test(bodyText)) {
      return;
    }

    let filled = false;

    if (platform === "codeforces") {
      const textarea = document.querySelector("#sourceCodeTextarea, textarea[name='source']");
      if (textarea) {
        textarea.value = job.sourceCode;
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        textarea.dispatchEvent(new Event("change", { bubbles: true }));
        filled = true;
      }
      if (filled && job.autoSubmit) {
        const submitBtn = document.querySelector("#singlePageSubmitButton, input[type='submit'][value='Submit']");
        if (submitBtn) {
          await chrome.storage.local.remove(["dia_pending_submit"]);
          submitBtn.click();
          return;
        }
      }
    } else if (platform === "leetcode") {
      // Monaco editor instance on LeetCode
      const monacoTextArea = document.querySelector(".monaco-editor textarea");
      if (monacoTextArea) {
        monacoTextArea.focus();
        document.execCommand("selectAll", false, null);
        document.execCommand("insertText", false, job.sourceCode);
        filled = true;
      }
      if (filled && job.autoSubmit) {
        const submitBtn = document.querySelector("button[data-e2e-locator='console-submit-button']");
        if (submitBtn && !submitBtn.disabled) {
          await chrome.storage.local.remove(["dia_pending_submit"]);
          submitBtn.click();
          return;
        }
      }
    } else if (platform === "codechef" || platform === "gfg") {
      const editorBox = document.querySelector(".ace_text-input, .monaco-editor textarea, textarea");
      if (editorBox) {
        editorBox.focus();
        document.execCommand("selectAll", false, null);
        document.execCommand("insertText", false, job.sourceCode);
        filled = true;
      }
    }

    if (filled) {
      await chrome.storage.local.remove(["dia_pending_submit"]);
    }
  }

  function checkVerdict() {
    const platform = detectPlatform();
    if (!platform) return;

    const text = document.body?.innerText || "";
    const isAccepted =
      (platform === "leetcode" && /\bAccepted\b/.test(text) && /Runtime\s*\d+\s*ms/i.test(text)) ||
      (platform === "gfg" && /Problem Solved Successfully/i.test(text)) ||
      (platform === "codechef" && /Correct Answer|Result:\s*100/i.test(text)) ||
      (platform === "codeforces" && /\bAccepted\b/.test(text));

    if (!isAccepted) return;

    const url = window.location.href.split("?")[0];
    const syncKey = `${platform}:${url}`;
    if (syncKey === lastSyncedKey) return;
    lastSyncedKey = syncKey;

    chrome.runtime.sendMessage({
      action: "syncAcceptedSolve",
      payload: {
        platform,
        problem_title: extractProblemTitle() || url,
        problem_url: url,
      },
    });
  }

  setTimeout(tryConsumePendingSubmit, 1200);
  const observer = new MutationObserver(() => {
    checkVerdict();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
