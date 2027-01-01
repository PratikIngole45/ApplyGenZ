// Runs on job/application pages to continue an active ApplyGenZ Auto-Fill & Apply session across Apply-button navigations.
(async function () {
  const { pendingAutoApply } = await chrome.storage.local.get(["pendingAutoApply"]);
  if (!pendingAutoApply || Date.now() > pendingAutoApply.expiresAt) {
    if (pendingAutoApply) await chrome.storage.local.remove(["pendingAutoApply"]);
    return;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isVisible = (el) => {
    const st = window.getComputedStyle(el);
    return st.display !== "none" && st.visibility !== "hidden" && el.offsetParent !== null;
  };

  // Wait briefly for SPA/modal form rendering
  await sleep(1000);

  const prof = pendingAutoApply.profile;
  const shouldSubmit = pendingAutoApply.autoSubmit;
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

  const inputs = Array.from(
    document.querySelectorAll(
      "input:not([type=hidden]):not([type=file]):not([type=submit]):not([type=button]):not([type=checkbox]):not([type=radio]), textarea, select"
    )
  ).filter(isVisible);

  if (inputs.length === 0) return;

  const hasCaptcha = Boolean(
    document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], [class*="captcha" i], [id*="captcha" i]'
    )
  );
  const bodyLower = (document.body.innerText || "").toLowerCase();
  const needsLoginOrOtp = bodyLower.includes("enter otp") || bodyLower.includes("verify you are human");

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

  // Clear pending flag once we processed the destination form page
  await chrome.storage.local.remove(["pendingAutoApply"]);

  if (shouldSubmit && filled > 0 && !hasCaptcha && !needsLoginOrOtp) {
    const submitBtn = Array.from(document.querySelectorAll('button[type="submit"], input[type="submit"], button')).find((el) => {
      if (!isVisible(el) || el.disabled) return false;
      const txt = (el.innerText || el.value || "").trim().toLowerCase();
      return /^(submit|submit application|apply|send application|confirm & apply)$/.test(txt);
    });
    if (submitBtn) {
      submitBtn.click();
    }
  }
})();
