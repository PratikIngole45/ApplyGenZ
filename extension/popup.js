const loginView = document.getElementById("login-view");
const readyView = document.getElementById("ready-view");
const statusEl = document.getElementById("status");

async function refreshUI() {
  const { token } = await chrome.storage.local.get(["token"]);
  if (token) {
    loginView.classList.add("hidden");
    readyView.classList.remove("hidden");
    statusEl.textContent = "Signed in. Open any job page and click Auto-Fill & Apply.";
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
  const autoSubmit = document.getElementById("auto-submit").checked;
  statusEl.textContent = "Fetching verified profile...";
  try {
    const res = await fetch(`${apiUrl}/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error("Session expired. Please sign in again.");
    const profile = await res.json();
    // Save a 30s continuation token so if clicking Apply navigates to a new page, content.js resumes automatically
    await chrome.storage.local.set({
      pendingAutoApply: { profile, autoSubmit, expiresAt: Date.now() + 30000 },
    });
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [profile, autoSubmit],
      func: async (prof, shouldSubmit) => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const isVisible = (el) => {
          const st = window.getComputedStyle(el);
          return st.display !== "none" && st.visibility !== "hidden" && el.offsetParent !== null;
        };

        const p = prof.personal || {};
        const edu = (prof.education && prof.education[0]) || {};
        const skills = (prof.skills || []).map((s) => s.name).join(", ");
        const map = [
          { keys: ["full_name", "fullname", "full name", "candidate_name", "your name", "first_name", "name"], val: p.full_name },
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

        const getInputs = () =>
          Array.from(
            document.querySelectorAll(
              "input:not([type=hidden]):not([type=file]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]), textarea, select"
            )
          ).filter(isVisible);

        let inputs = getInputs();
        let clickedApply = false;
        if (inputs.length === 0) {
          const applyBtn = Array.from(document.querySelectorAll("button, a")).find((el) => {
            if (!isVisible(el)) return false;
            const txt = (el.innerText || el.textContent || "").trim().toLowerCase();
            return /^(apply|apply now|easy apply|apply for this job|apply on company site)$/.test(txt);
          });
          if (applyBtn) {
            applyBtn.click();
            clickedApply = true;
            await sleep(950);
            inputs = getInputs();
          }
        }

        const hasCaptcha = Boolean(
          document.querySelector(
            'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], [class*="captcha" i], [id*="captcha" i]'
          )
        );
        const bodyLower = (document.body.innerText || "").toLowerCase();
        const needsLoginOrOtp =
          bodyLower.includes("enter otp") ||
          bodyLower.includes("verify you are human") ||
          (inputs.length === 0 && (bodyLower.includes("sign in to apply") || bodyLower.includes("login to apply")));

        let filled = 0;
        for (const el of inputs) {
          const labelEl = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : el.closest("label");
          const hint = `${el.name || ""} ${el.id || ""} ${el.placeholder || ""} ${el.getAttribute("aria-label") || ""} ${labelEl ? labelEl.innerText : ""}`.toLowerCase();
          for (const entry of map) {
            if (!entry.val) continue;
            if (entry.keys.some((k) => hint.includes(k))) {
              if (el.tagName === "SELECT") {
                const opt = Array.from(el.options).find((o) => o.text.toLowerCase().includes(String(entry.val).toLowerCase()));
                if (opt && el.value !== opt.value) {
                  el.value = opt.value;
                  el.dispatchEvent(new Event("change", { bubbles: true }));
                  filled++;
                }
              } else if (!el.value) {
                el.value = entry.val;
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
                filled++;
              }
              break;
            }
          }
        }

        let submitted = false;
        if (shouldSubmit && filled > 0 && !hasCaptcha && !needsLoginOrOtp) {
          const submitBtn = Array.from(document.querySelectorAll('button[type="submit"], input[type="submit"], button')).find((el) => {
            if (!isVisible(el) || el.disabled) return false;
            const txt = (el.innerText || el.value || "").trim().toLowerCase();
            return /^(submit|submit application|apply|send application|confirm & apply)$/.test(txt);
          });
          if (submitBtn) {
            submitBtn.click();
            submitted = true;
          }
        }

        return { filled, clickedApply, submitted, hasCaptcha, needsLoginOrOtp, inputCount: inputs.length };
      },
    });

    if (result.submitted) {
      await chrome.storage.local.remove(["pendingAutoApply"]);
      statusEl.textContent = `Auto-filled ${result.filled} field(s) and submitted the application.`;
    } else if (result.hasCaptcha || result.needsLoginOrOtp) {
      await chrome.storage.local.remove(["pendingAutoApply"]);
      statusEl.textContent = `Filled ${result.filled} field(s). Portal requires login/OTP/CAPTCHA — please complete that step manually.`;
    } else if (result.clickedApply && result.inputCount === 0) {
      statusEl.textContent = `Clicked "Apply" — continuing automatically on the application form...`;
    } else {
      await chrome.storage.local.remove(["pendingAutoApply"]);
      statusEl.textContent = `Auto-filled ${result.filled} field(s) from your verified profile. Review and submit.`;
    }
  } catch (err) {
    statusEl.textContent = err.message;
  }
});

refreshUI();
