const loginView = document.getElementById("login-view");
const readyView = document.getElementById("ready-view");
const statusEl = document.getElementById("status");

async function refreshUI() {
  const { token } = await chrome.storage.local.get(["token"]);
  if (token) {
    loginView.classList.add("hidden");
    readyView.classList.remove("hidden");
    statusEl.textContent = "Signed in. Open any job form and click Auto-Fill.";
  } else {
    loginView.classList.remove("hidden");
    readyView.classList.add("hidden");
  }
}

document.getElementById("login-btn").addEventListener("click", async () => {
  const apiUrl = document.getElementById("api-url").value.trim().replace(/\/$/, "");
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  statusEl.textContent = "Signing in...";
  try {
    const res = await fetch(`${apiUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error("Invalid email or password");
    const data = await res.json();
    await chrome.storage.local.set({ token: data.access_token, apiUrl });
    await refreshUI();
  } catch (err) {
    statusEl.textContent = err.message;
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await chrome.storage.local.remove(["token"]);
  statusEl.textContent = "Signed out.";
  await refreshUI();
});

document.getElementById("fill-btn").addEventListener("click", async () => {
  const { token, apiUrl } = await chrome.storage.local.get(["token", "apiUrl"]);
  if (!token) return;
  statusEl.textContent = "Fetching verified profile...";
  try {
    const res = await fetch(`${apiUrl}/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error("Session expired. Please sign in again.");
    const profile = await res.json();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [profile],
      func: (prof) => {
        const p = prof.personal || {};
        const edu = (prof.education && prof.education[0]) || {};
        const skills = (prof.skills || []).map((s) => s.name).join(", ");
        const map = [
          { keys: ["full_name", "fullname", "name", "candidate_name", "first_name"], val: p.full_name },
          { keys: ["email", "e-mail"], val: prof.email },
          { keys: ["phone", "mobile", "tel", "contact"], val: p.phone },
          { keys: ["location", "city", "address"], val: p.location },
          { keys: ["linkedin"], val: p.linkedin_url },
          { keys: ["github"], val: p.github_url },
          { keys: ["portfolio", "website"], val: p.portfolio_url },
          { keys: ["college", "university", "school", "institute"], val: edu.college },
          { keys: ["degree", "qualification"], val: edu.degree },
          { keys: ["branch", "major", "specialization"], val: edu.branch },
          { keys: ["graduation", "grad_year", "passing_year"], val: edu.graduation_year ? String(edu.graduation_year) : "" },
          { keys: ["cgpa", "gpa"], val: edu.cgpa ? String(edu.cgpa) : "" },
          { keys: ["skills"], val: skills },
        ];

        let filled = 0;
        const inputs = document.querySelectorAll("input:not([type=hidden]):not([type=file]):not([type=submit]), textarea");
        for (const el of inputs) {
          const hint = `${el.name || ""} ${el.id || ""} ${el.placeholder || ""} ${el.getAttribute("aria-label") || ""}`.toLowerCase();
          for (const entry of map) {
            if (!entry.val) continue;
            if (entry.keys.some((k) => hint.includes(k))) {
              if (!el.value) {
                el.value = entry.val;
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
                filled++;
              }
              break;
            }
          }
        }
        return filled;
      },
    });
    statusEl.textContent = `Auto-filled ${result} field(s) from your verified profile! Review and submit.`;
  } catch (err) {
    statusEl.textContent = err.message;
  }
});

refreshUI();
