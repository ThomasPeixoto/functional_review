/* Starts the app. Local build: data.js sets REVIEW_DATA. Online build: data.js sets REVIEW_ENC (full text
 * encrypted with AES-GCM, key from a passphrase by PBKDF2); the passphrase is asked here and, if the
 * reviewer wants, remembered in this browser. Also the light/dark theme switch. */
(() => {
  const THEME = "revfd_metodos_theme", PASS = "revfd_metodos_pass";
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

  // ---------- theme: follows the system until the button is used, then light <-> dark ----------
  const sysDark = () => window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
  const current = () => { const v = get(THEME); return v === "light" || v === "dark" ? v : (sysDark() ? "dark" : "light"); };
  const applyTheme = () => {
    const t = current();
    document.documentElement.setAttribute("data-theme", t);
    const b = document.getElementById("btn-theme");
    if (b) { b.textContent = t === "dark" ? "Tema: escuro" : "Tema: claro"; b.title = "Trocar para o tema " + (t === "dark" ? "claro" : "escuro"); }
  };
  applyTheme();
  document.getElementById("btn-theme").onclick = () => { set(THEME, current() === "dark" ? "light" : "dark"); applyTheme(); };

  if (window.REVIEW_DATA) { window.startReviewApp(); return; }

  // ---------- encrypted data ----------
  const E = window.REVIEW_ENC;
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function decrypt(pass) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(E.salt), iterations: E.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const zipped = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(E.iv) }, key, b64(E.ct));
    const stream = new Blob([zipped]).stream().pipeThrough(new DecompressionStream("deflate"));
    return JSON.parse(await new Response(stream).text());
  }

  const dlg = document.getElementById("lock");
  const form = document.getElementById("lock-form"), input = document.getElementById("lock-pass");
  const msg = document.getElementById("lock-msg"), remember = document.getElementById("lock-remember");
  async function tryOpen(pass, silent) {
    msg.textContent = "Abrindo…";
    try {
      window.REVIEW_DATA = await decrypt(pass);
      if (remember.checked) set(PASS, pass);
      if (dlg.open) dlg.close();
      window.startReviewApp();
      return true;
    } catch (e) {
      msg.textContent = silent ? "" : "Senha incorreta.";
      if (silent) set(PASS, null);
      return false;
    }
  }
  form.addEventListener("submit", (ev) => { ev.preventDefault(); tryOpen(input.value.trim(), false); });
  dlg.addEventListener("cancel", (ev) => ev.preventDefault());
  const saved = get(PASS);
  (async () => {
    if (saved && await tryOpen(saved, true)) return;
    dlg.showModal();
    input.focus();
  })();
})();
