/* Validation app for the reef-fish functional-approach review (pilot).
 * Static: reads window.VALIDATION_DATA (data.js), keeps answers in localStorage
 * per reviewer, exports/imports a JSON file. No server, no dependencies.
 */
(function () {
  "use strict";

  const DATA = window.VALIDATION_DATA;
  const STORE_PREFIX = "revfd-validation::" + DATA.version + "::";
  const REVIEWERS_KEY = "revfd-validation::reviewers";
  const SCREEN_FORMS = [
    ["trophic_group_or_diet", "grupo trófico / dieta"],
    ["functional_traits", "atributos funcionais"],
    ["functional_diversity_metric", "métrica de diversidade funcional"],
    ["function_measured_per_se", "função medida per se"],
    ["functional_role_mentioned", "papel funcional discutido"],
    ["redundancy_or_vulnerability", "redundância / vulnerabilidade"],
  ];
  const YNU = [["yes", "sim"], ["no", "não"], ["unclear", "incerto"]];
  const VERDICTS = [["correct", "correto"], ["partial", "parcial"], ["wrong", "errado"], ["cant_tell", "não dá"]];
  const NEEDS_FIX = new Set(["partial", "wrong"]);

  // ---------------- state ----------------
  let reviewer = null;
  let answers = null;   // { screening: {id: {...}}, extraction: {"id|field": {...}}, relationships: {n: {...}} }
  const ui = { tab: "screening", sIdx: 0, pIdx: 0, rIdx: 0, round: "1" };

  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const doiLink = (doi) => doi ? `<a href="${esc(doi)}" target="_blank" rel="noopener">${esc(doi.replace("https://doi.org/", ""))}</a>` : "sem DOI";

  function storageGet(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function storageSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function emptyAnswers() { return { screening: {}, extraction: {}, relationships: {} }; }
  function persist() {
    answers.updated_at = new Date().toISOString();
    if (!storageSet(STORE_PREFIX + reviewer, answers)) toast("Não consegui salvar no navegador. Exporte as respostas.", true);
  }

  let toastTimer = null;
  function toast(msg, err) {
    const t = $("#toast");
    t.textContent = msg;
    t.className = "toast show" + (err ? " err" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = "toast"; }, err ? 3500 : 1300);
  }

  // ---------------- login ----------------
  function openLogin() {
    const list = storageGet(REVIEWERS_KEY, []);
    const sel = $("#login-select");
    sel.innerHTML = `<option value="">— novo revisor —</option>` +
      list.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("");
    $("#login-name").value = "";
    $("#login").showModal();
  }
  $("#login-form").addEventListener("submit", (ev) => {
    const name = ($("#login-name").value.trim() || $("#login-select").value).trim();
    if (!name) { ev.preventDefault(); toast("Escolha um revisor ou digite um nome.", true); return; }
    const list = storageGet(REVIEWERS_KEY, []);
    if (!list.includes(name)) { list.push(name); storageSet(REVIEWERS_KEY, list); }
    reviewer = name;
    answers = storageGet(STORE_PREFIX + name, emptyAnswers());
    ui.sIdx = firstPending(DATA.screening.length, (i) => !answers.screening[DATA.screening[i].id]);
    ui.rIdx = firstPending(DATA.relationships.length, (i) => !answers.relationships[DATA.relationships[i].n]);
    $("#reviewer-chip").textContent = "Revisor: " + name + " (trocar)";
    render();
  });
  $("#reviewer-chip").addEventListener("click", openLogin);
  $("#login").addEventListener("cancel", (ev) => { if (!reviewer) ev.preventDefault(); });

  function firstPending(n, isPending) {
    for (let i = 0; i < n; i++) if (isPending(i)) return i;
    return 0;
  }

  // ---------------- counts ----------------
  function counts() {
    const s = DATA.screening.filter((x) => answers.screening[x.id]).length;
    const ePapers = papersInRound();
    const eTotal = ePapers.reduce((a, p) => a + p.fields.length, 0);
    const eDone = ePapers.reduce((a, p) => a + p.fields.filter((f) => fieldDone(p.id, f.field)).length, 0);
    const r = DATA.relationships.filter((x) => answers.relationships[x.n]?.verdict).length;
    return { s, eDone, eTotal, r };
  }
  function fieldDone(pid, field) {
    const a = answers.extraction[pid + "|" + field];
    return !!(a && a.verdict && (!NEEDS_FIX.has(a.verdict) || (a.fix || "").trim()));
  }
  function papersInRound() {
    const max = ui.round === "all" ? 3 : Number(ui.round);
    return DATA.papers.filter((p) => p.round <= max);
  }
  function updateCounts() {
    const c = counts();
    $("#c-screening").textContent = `${c.s}/${DATA.screening.length}`;
    $("#c-extraction").textContent = `${c.eDone}/${c.eTotal}`;
    $("#c-relationships").textContent = `${c.r}/${DATA.relationships.length}`;
  }

  // ---------------- render ----------------
  function render() {
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === ui.tab));
    updateCounts();
    const view = $("#view");
    if (ui.tab === "screening") view.innerHTML = renderScreening();
    else if (ui.tab === "extraction") view.innerHTML = renderExtraction();
    else if (ui.tab === "relationships") view.innerHTML = renderRelationship();
    else view.innerHTML = renderAgreement();
    window.scrollTo({ top: 0 });
  }

  function choiceRow(name, options, current) {
    return `<div class="choices">` + options.map(([v, label]) =>
      `<button type="button" class="choice${current === v ? " sel" : ""}" data-set="${name}" data-val="${v}">${label}</button>`
    ).join("") + `</div>`;
  }

  // --- screening (blind)
  let draft = null; // unsaved answer of the current abstract
  function renderScreening() {
    const item = DATA.screening[ui.sIdx];
    if (!draft || draft.id !== item.id) {
      const saved = answers.screening[item.id] || {};
      draft = { id: item.id, wa: saved.wa || "", functional: saved.functional || "",
                forms: [...(saved.forms || [])], notes: saved.notes || "" };
    }
    const done = !!answers.screening[item.id];
    const c = counts();
    return `
      <div class="progress"><div style="width:${100 * c.s / DATA.screening.length}%"></div></div>
      <div class="card">
        <div class="meta"><span><span class="status-dot${done ? " done" : ""}"></span>${item.n} de ${DATA.screening.length}</span>
          <span>${esc(item.year)}</span><span>${esc(item.journal)}</span><span>${doiLink(item.doi)}</span></div>
        <h2>${esc(item.title)}</h2>
        <div class="abstract">${esc(item.abstract)}</div>
      </div>
      <div class="card">
        <div class="question">Os dados vêm do Atlântico Ocidental? <span class="muted">(1/2/3)</span></div>
        ${choiceRow("wa", YNU, draft.wa)}
        <div class="question">Usa alguma abordagem funcional? <span class="muted">(7/8/9)</span></div>
        ${choiceRow("functional", YNU, draft.functional)}
        <div class="question">Formas que aparecem <span class="muted">(opcional)</span></div>
        <div class="checks">${SCREEN_FORMS.map(([v, l]) =>
          `<label><input type="checkbox" data-form="${v}"${draft.forms.includes(v) ? " checked" : ""}> ${l}</label>`).join("")}</div>
        <div class="question">Observações <span class="muted">(opcional)</span></div>
        <textarea id="s-notes" rows="2">${esc(draft.notes)}</textarea>
      </div>
      <div class="navbar">
        <div class="left"><button class="ghost" data-nav="s-prev"${ui.sIdx === 0 ? " disabled" : ""}>◀ Anterior</button>
          <button class="ghost" data-nav="s-pending">Próximo pendente</button></div>
        <div class="right"><button data-nav="s-save">Salvar &amp; avançar ▶</button></div>
      </div>`;
  }
  function saveScreening() {
    draft.notes = $("#s-notes") ? $("#s-notes").value : draft.notes;
    const missing = [];
    if (!draft.wa) missing.push("Atlântico Ocidental");
    if (!draft.functional) missing.push("abordagem funcional");
    if (missing.length) { toast("Falta responder: " + missing.join(", ") + ". Nada foi gravado.", true); return false; }
    answers.screening[draft.id] = { wa: draft.wa, functional: draft.functional, forms: draft.forms,
                                    notes: draft.notes, at: new Date().toISOString() };
    persist();
    toast("Gravado.");
    return true;
  }

  // --- extraction
  function renderExtraction() {
    const papers = papersInRound();
    if (ui.pIdx >= papers.length) ui.pIdx = 0;
    const p = papers[ui.pIdx];
    const c = counts();
    const opts = papers.map((x, i) => {
      const done = x.fields.every((f) => fieldDone(x.id, f.field));
      return `<option value="${i}"${i === ui.pIdx ? " selected" : ""}>${done ? "✓ " : ""}${i + 1}. ${esc(x.title.slice(0, 80))}</option>`;
    }).join("");
    const fields = p.fields.map((f) => {
      const a = answers.extraction[p.id + "|" + f.field] || {};
      const need = NEEDS_FIX.has(a.verdict) && !(a.fix || "").trim();
      return `
        <div class="field">
          <div class="label">${esc(f.field)}</div>
          <div>
            <div class="value">${esc(f.value) || '<span class="muted">(vazio)</span>'}</div>
            ${f.evidence ? `<div class="evidence">“${esc(f.evidence)}”</div>` : ""}
            <div class="verdicts">${VERDICTS.map(([v, l]) =>
              `<button type="button" class="v ${v}${a.verdict === v ? " sel" : ""}" data-ex="${esc(f.field)}" data-val="${v}">${l}</button>`).join("")}</div>
            <div class="fix${need ? " need" : ""}"${NEEDS_FIX.has(a.verdict) || a.fix ? "" : " hidden"}>
              <input type="text" data-fix="${esc(f.field)}" placeholder="valor correto (obrigatório em parcial/errado)" value="${esc(a.fix || "")}">
            </div>
          </div>
        </div>`;
    }).join("");
    return `
      <div class="navbar">
        <div class="left">
          <label class="muted" for="round">Rodada</label>
          <select id="round" style="width:auto">
            <option value="1"${ui.round === "1" ? " selected" : ""}>1 (15 artigos)</option>
            <option value="2"${ui.round === "2" ? " selected" : ""}>1–2 (30)</option>
            <option value="all"${ui.round === "all" ? " selected" : ""}>todas (${DATA.papers.length})</option>
          </select>
        </div>
        <div class="right muted">${c.eDone}/${c.eTotal} campos conferidos</div>
      </div>
      <div class="progress"><div style="width:${100 * c.eDone / Math.max(1, c.eTotal)}%"></div></div>
      <select id="paper-select">${opts}</select>
      <div class="card" style="margin-top:12px">
        <div class="meta"><span>artigo ${ui.pIdx + 1} de ${papers.length}</span><span>${esc(p.year)}</span>
          <span>${esc(p.journal)}</span><span>${doiLink(p.doi)}</span><span>${esc(p.id)}</span></div>
        <h2>${esc(p.title)}</h2>
        ${fields}
      </div>
      <div class="navbar">
        <div class="left"><button class="ghost" data-nav="p-prev"${ui.pIdx === 0 ? " disabled" : ""}>◀ Artigo anterior</button></div>
        <div class="right"><button data-nav="p-next">Próximo artigo ▶</button></div>
      </div>`;
  }
  function currentPaper() { return papersInRound()[ui.pIdx]; }

  // --- relationships
  function renderRelationship() {
    const r = DATA.relationships[ui.rIdx];
    const a = answers.relationships[r.n] || {};
    const c = counts();
    const row = (k, v) => `<tr><th style="width:170px">${k}</th><td>${esc(v) || '<span class="muted">—</span>'}</td></tr>`;
    return `
      <div class="progress"><div style="width:${100 * c.r / DATA.relationships.length}%"></div></div>
      <div class="card">
        <div class="meta"><span><span class="status-dot${a.verdict ? " done" : ""}"></span>${r.n} de ${DATA.relationships.length}</span>
          <span>${doiLink(r.doi)}</span><span>${esc(r.id)}</span></div>
        <table>
          ${row("preditor", r.predictor)}${row("resposta", r.response)}${row("tipo de resposta", r.response_type)}
          ${row("direção", r.direction)}${row("significância", r.significance)}${row("estatística", r.statistic)}
          ${row("escala", r.scale)}
        </table>
        <div class="evidence" style="margin-top:10px">“${esc(r.evidence)}”</div>
        <div class="question">Veredito</div>
        <div class="verdicts">${VERDICTS.map(([v, l]) =>
          `<button type="button" class="v ${v}${a.verdict === v ? " sel" : ""}" data-rel="${r.n}" data-val="${v}">${l}</button>`).join("")}</div>
        <div class="question">Correção <span class="muted">(obrigatória em parcial/errado)</span></div>
        <input type="text" id="r-fix" value="${esc(a.fix || "")}" placeholder="o que está errado e o valor certo">
      </div>
      <div class="navbar">
        <div class="left"><button class="ghost" data-nav="r-prev"${ui.rIdx === 0 ? " disabled" : ""}>◀ Anterior</button>
          <button class="ghost" data-nav="r-pending">Próxima pendente</button></div>
        <div class="right"><button data-nav="r-save">Salvar &amp; avançar ▶</button></div>
      </div>`;
  }
  function saveRelationship() {
    const r = DATA.relationships[ui.rIdx];
    const a = answers.relationships[r.n] || {};
    a.fix = $("#r-fix").value;
    if (!a.verdict) { toast("Escolha um veredito. Nada foi gravado.", true); return false; }
    if (NEEDS_FIX.has(a.verdict) && !a.fix.trim()) { toast("Em parcial/errado, escreva a correção.", true); return false; }
    a.at = new Date().toISOString();
    answers.relationships[r.n] = a;
    persist();
    toast("Gravado.");
    return true;
  }

  // --- agreement
  function decodeModel() { return JSON.parse(atob(DATA.model_b64)); }
  const pct = (x) => (x === null || isNaN(x)) ? "—" : (100 * x).toFixed(1) + "%";
  function renderAgreement() {
    const c = counts();
    let screening;
    if (c.s < DATA.screening.length) {
      screening = `<p>Você respondeu <b>${c.s} de ${DATA.screening.length}</b> abstracts. A concordância com o modelo
        aparece quando os 100 estiverem respondidos, para a triagem continuar cega.</p>`;
    } else {
      const model = decodeModel();
      let a = 0, b = 0, cc = 0, d = 0;
      const disagree = [];
      DATA.screening.forEach((it) => {
        const s = answers.screening[it.id];
        const rev = s.wa === "yes" && s.functional === "yes" ? 1 : 0;
        const mod = model[it.id].include;
        if (rev && mod) a++; else if (rev && !mod) b++; else if (!rev && mod) cc++; else d++;
        if (rev !== mod) disagree.push({ it, s, m: model[it.id], rev, mod });
      });
      const n = a + b + cc + d, po = (a + d) / n;
      const pe = ((a + b) * (a + cc) + (cc + d) * (b + d)) / (n * n);
      const kappa = pe === 1 ? null : (po - pe) / (1 - pe);
      screening = `
        <div class="stats">
          <div class="stat"><div class="muted">kappa de Cohen</div><div class="big">${kappa === null ? "—" : kappa.toFixed(2)}</div></div>
          <div class="stat"><div class="muted">concordância observada</div><div class="big">${pct(po)}</div></div>
          <div class="stat"><div class="muted">sensibilidade do modelo</div><div class="big">${pct(a / (a + b))}</div></div>
          <div class="stat"><div class="muted">especificidade do modelo</div><div class="big">${pct(d / (cc + d))}</div></div>
        </div>
        <table><tr><th></th><th class="num">modelo inclui</th><th class="num">modelo exclui</th></tr>
          <tr><th>você inclui</th><td class="num">${a}</td><td class="num">${b}</td></tr>
          <tr><th>você exclui</th><td class="num">${cc}</td><td class="num">${d}</td></tr></table>
        <h3 style="margin-top:14px">Discordâncias (${disagree.length})</h3>
        <table><tr><th>#</th><th>título</th><th>você (AO / funcional)</th><th>modelo (regiões / funcional)</th></tr>
        ${disagree.map((x) => `<tr><td>${x.it.n}</td><td>${esc(x.it.title)}</td>
          <td>${x.s.wa} / ${x.s.functional}</td><td>${esc(x.m.regions.join(", "))} / ${x.m.functional}</td></tr>`).join("")}</table>`;
    }

    const fields = DATA.papers[0].fields.map((f) => f.field);
    const tally = (pairs) => {
      const t = { correct: 0, partial: 0, wrong: 0, cant_tell: 0 };
      pairs.forEach((v) => { if (v && t[v] !== undefined) t[v]++; });
      const judged = t.correct + t.partial + t.wrong;
      return { ...t, acc: judged ? t.correct / judged : null };
    };
    const rows = fields.map((fld) => {
      const t = tally(DATA.papers.map((p) => (answers.extraction[p.id + "|" + fld] || {}).verdict));
      return `<tr><td>${esc(fld)}</td><td class="num">${t.correct}</td><td class="num">${t.partial}</td>
        <td class="num">${t.wrong}</td><td class="num">${t.cant_tell}</td><td class="num">${pct(t.acc)}</td></tr>`;
    }).join("");
    const all = tally(Object.values(answers.extraction).map((x) => x.verdict));
    const rel = tally(Object.values(answers.relationships).map((x) => x.verdict));
    return `
      <div class="card"><h2>Triagem cega</h2>${screening}</div>
      <div class="card"><h2>Extração: acurácia por campo</h2>
        <p class="muted">% correto = correto / (correto + parcial + errado); "não dá" fica fora.</p>
        <table><tr><th>campo</th><th class="num">correto</th><th class="num">parcial</th><th class="num">errado</th><th class="num">não dá</th><th class="num">% correto</th></tr>
        ${rows}
        <tr><th>todos</th><th class="num">${all.correct}</th><th class="num">${all.partial}</th><th class="num">${all.wrong}</th><th class="num">${all.cant_tell}</th><th class="num">${pct(all.acc)}</th></tr></table>
      </div>
      <div class="card"><h2>Relações</h2>
        <div class="stats">
          <div class="stat"><div class="muted">conferidas</div><div class="big">${c.r}/${DATA.relationships.length}</div></div>
          <div class="stat"><div class="muted">% correto</div><div class="big">${pct(rel.acc)}</div></div>
          <div class="stat"><div class="muted">parcial / errado</div><div class="big">${rel.partial} / ${rel.wrong}</div></div>
        </div>
      </div>`;
  }

  // ---------------- events ----------------
  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("button, input[type=checkbox]");
    if (!t || !answers) return;
    if (t.matches("#tabs button")) {
      if (ui.tab === "screening" && draft) draft.notes = $("#s-notes")?.value ?? draft.notes;
      ui.tab = t.dataset.tab; render(); return;
    }
    if (t.dataset.set) { draft[t.dataset.set] = t.dataset.val; draft.notes = $("#s-notes").value; render(); return; }
    if (t.dataset.form) {
      const v = t.dataset.form;
      draft.forms = t.checked ? [...new Set([...draft.forms, v])] : draft.forms.filter((x) => x !== v);
      return;
    }
    if (t.dataset.ex) {
      const p = currentPaper(), key = p.id + "|" + t.dataset.ex;
      const a = answers.extraction[key] || {};
      a.verdict = t.dataset.val; a.at = new Date().toISOString();
      answers.extraction[key] = a; persist(); render();
      if (NEEDS_FIX.has(a.verdict) && !(a.fix || "").trim()) {
        const inp = document.querySelector(`input[data-fix="${CSS.escape(t.dataset.ex)}"]`);
        if (inp) { inp.scrollIntoView({ block: "center" }); inp.focus(); }
      }
      return;
    }
    if (t.dataset.rel) {
      const n = Number(t.dataset.rel);
      const a = answers.relationships[n] || {};
      a.fix = $("#r-fix").value; a.verdict = t.dataset.val;
      answers.relationships[n] = a; persist(); render(); return;
    }
    if (t.dataset.nav) navigate(t.dataset.nav);
  });

  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.id === "round") { ui.round = t.value; ui.pIdx = 0; render(); }
    if (t.id === "paper-select") { ui.pIdx = Number(t.value); render(); }
    if (t.dataset && t.dataset.fix) {
      const p = currentPaper(), key = p.id + "|" + t.dataset.fix;
      const a = answers.extraction[key] || {};
      a.fix = t.value; answers.extraction[key] = a; persist(); updateCounts();
      t.parentElement.classList.toggle("need", NEEDS_FIX.has(a.verdict) && !t.value.trim());
    }
  });

  function navigate(cmd) {
    const N = DATA.screening.length, R = DATA.relationships.length;
    if (cmd === "s-prev") { draft = null; ui.sIdx = Math.max(0, ui.sIdx - 1); }
    else if (cmd === "s-next") { draft = null; ui.sIdx = Math.min(N - 1, ui.sIdx + 1); }
    else if (cmd === "s-save") {
      if (!saveScreening()) return;
      draft = null;
      if (ui.sIdx < N - 1) ui.sIdx++;
      else toast("Último abstract. Veja a aba Concordância.");
    }
    else if (cmd === "s-pending") {
      draft = null;
      const i = DATA.screening.findIndex((x, k) => k > ui.sIdx && !answers.screening[x.id]);
      const j = i >= 0 ? i : DATA.screening.findIndex((x) => !answers.screening[x.id]);
      if (j < 0) { toast("Não há abstracts pendentes."); return; }
      ui.sIdx = j;
    }
    else if (cmd === "p-prev") ui.pIdx = Math.max(0, ui.pIdx - 1);
    else if (cmd === "p-next") {
      const p = currentPaper();
      const left = p.fields.filter((f) => !fieldDone(p.id, f.field)).length;
      if (left) toast(`Este artigo ainda tem ${left} campo(s) sem veredito ou sem correção.`, true);
      if (ui.pIdx < papersInRound().length - 1) ui.pIdx++;
      else { toast("Último artigo desta rodada."); return; }
    }
    else if (cmd === "r-prev") ui.rIdx = Math.max(0, ui.rIdx - 1);
    else if (cmd === "r-next") ui.rIdx = Math.min(R - 1, ui.rIdx + 1);
    else if (cmd === "r-save") {
      if (!saveRelationship()) return;
      if (ui.rIdx < R - 1) ui.rIdx++; else toast("Última relação.");
    }
    else if (cmd === "r-pending") {
      const i = DATA.relationships.findIndex((x, k) => k > ui.rIdx && !answers.relationships[x.n]?.verdict);
      const j = i >= 0 ? i : DATA.relationships.findIndex((x) => !answers.relationships[x.n]?.verdict);
      if (j < 0) { toast("Não há relações pendentes."); return; }
      ui.rIdx = j;
    }
    render();
  }

  document.addEventListener("keydown", (ev) => {
    if (!answers || document.querySelector("dialog[open]")) return;
    const typing = ev.target.matches("input[type=text], textarea, select");
    const prefix = { screening: "s", extraction: "p", relationships: "r" }[ui.tab];
    if (!prefix) return;
    if (ev.ctrlKey && ev.key === "ArrowLeft") { ev.preventDefault(); navigate(prefix + "-prev"); return; }
    if (ev.ctrlKey && ev.key === "ArrowRight") { ev.preventDefault(); navigate(prefix + "-next"); return; }
    if (ev.ctrlKey && ev.key === "Enter") {
      ev.preventDefault(); navigate(prefix === "p" ? "p-next" : prefix + "-save"); return;
    }
    if (ui.tab === "screening" && !typing && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
      const map = { "1": ["wa", "yes"], "2": ["wa", "no"], "3": ["wa", "unclear"],
                    "7": ["functional", "yes"], "8": ["functional", "no"], "9": ["functional", "unclear"] };
      if (map[ev.key]) { draft[map[ev.key][0]] = map[ev.key][1]; draft.notes = $("#s-notes").value; render(); }
    }
  });

  // ---------------- export / import ----------------
  $("#btn-export").addEventListener("click", () => {
    if (!answers) return;
    const payload = { app: "revfd-validation", version: DATA.version, reviewer,
                      exported_at: new Date().toISOString(), counts: counts(), answers };
    const blob = new Blob([JSON.stringify(payload, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    const safe = reviewer.normalize("NFD").replace(/[^\w-]+/g, "_");
    a.href = URL.createObjectURL(blob);
    a.download = `validacao_${safe}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Arquivo exportado.");
  });
  $("#btn-import").addEventListener("click", () => $("#file-import").click());
  $("#file-import").addEventListener("change", async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = "";
    if (!f || !answers) return;
    try {
      const p = JSON.parse(await f.text());
      if (p.app !== "revfd-validation" || !p.answers) throw new Error("arquivo não é deste app");
      if (p.version !== DATA.version && !confirm(`O arquivo é da versão ${p.version}, o app é ${DATA.version}. Importar mesmo assim?`)) return;
      if (!confirm(`Importar as respostas de "${p.reviewer}" para "${reviewer}"? Respostas do arquivo substituem as atuais nos mesmos itens.`)) return;
      for (const part of ["screening", "extraction", "relationships"]) Object.assign(answers[part], p.answers[part] || {});
      persist(); draft = null; render(); toast("Respostas importadas.");
    } catch (e) { toast("Não consegui importar: " + e.message, true); }
  });

  $("#btn-guide").addEventListener("click", () => $("#guide").showModal());
  window.addEventListener("beforeunload", () => { if (answers) persist(); });

  openLogin();
})();
