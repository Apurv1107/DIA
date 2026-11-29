// Passive Accepted (AC) Verdict Watcher on LeetCode, GFG, CodeChef, and Codeforces.
// When an official Accepted banner appears after the user submits a solution,
// automatically registers `Official AC` in DIA.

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

  const observer = new MutationObserver(() => {
    checkVerdict();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
