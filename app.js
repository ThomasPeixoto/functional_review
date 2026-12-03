/* Validation app for the reef-fish functional-approach review (pilot).
 * Static: reads window.VALIDATION_DATA (data.js), keeps answers in localStorage
 * per reviewer, exports/imports a JSON file. No server, no dependencies.
 */
(function () {
  "use strict";

  const DATA = window.VALIDATION_DATA;
  const STORE_PREFIX = "revfd-validation::" + DATA.version + "::";
  // reviewer list kept per app version, so profiles from earlier versions do not reappear (03/12)
  const REVIEWERS_KEY = "revfd-validation-reviewers::" + DATA.version;
  // answers saved by earlier versions of the app are discarded (user, 03/12): every reviewer
  // starts again on the current items. Only the colour preference stays.
  try {
    Object.keys(localStorage)
      .filter((k) => (k.startsWith("revfd-validation::") && !k.startsWith(STORE_PREFIX)
                      && k !== "revfd-validation::hl-off")
                  || (k.startsWith("revfd-validation-reviewers::") && k !== REVIEWERS_KEY))
      .forEach((k) => localStorage.removeItem(k));
    // keep in the list only reviewers that have answers saved in this version
    const names = Object.keys(localStorage).filter((k) => k.startsWith(STORE_PREFIX))
      .map((k) => k.slice(STORE_PREFIX.length));
    localStorage.setItem(REVIEWERS_KEY, JSON.stringify(names));
  } catch (e) { /* storage blocked: nothing to clean */ }
  // screening options in English, as the model receives them (user, 03/12)
  const SCREEN_FORMS = [
    ["trophic_group_or_diet", "Trophic group or diet"],
    ["functional_traits", "Functional traits"],
    ["functional_diversity_metric", "Functional diversity metric"],
    ["function_measured_per_se", "Function measured per se"],
    ["functional_role_mentioned", "Functional role mentioned"],
    ["redundancy_or_vulnerability", "Redundancy or vulnerability"],
  ];
  const YNU = [["yes", "yes"], ["no", "no"], ["unclear", "unclear"]];
  // Structured verdicts: "incorrect" always asks for a structured correction, never free text,
  // so answers from different reviewers can be compared.
  const VERDICTS = [["correct", "correto"], ["incorrect", "incorreto"], ["cant_tell", "não dá para saber"]];
  const TEXT_ERRORS = [
    ["not_functional", "não é um achado funcional"],
    ["not_main", "não é o achado principal"],
    ["distorted", "exagera ou distorce o resultado"],
    ["contradicts", "contradiz o artigo"],
  ];
  // [key, label, categorical?] — categorical parts ask for the right value when wrong
  const REL_PARTS = [
    ["predictor", "preditor", false], ["predictor_category", "categoria do preditor", true],
    ["response", "resposta", false], ["response_level", "nível funcional da resposta", true],
    ["direction", "direção", true], ["significance", "significância", true],
    ["scale", "escala", true], ["species_scope", "espécies envolvidas", true],
    ["n_species", "nº de espécies", false], ["taxa", "táxons", false],
    ["meta_available", "dados para metanálise", true],
  ];
  const MISSED_VERDICTS = [["correct", "nada faltou"], ["incorrect", "faltou algo"], ["cant_tell", "não dá para saber"]];
  const PT = { yes: "sim", no: "não", not_reported: "não informado", not_applicable: "não se aplica",
               unclear: "incerto", all: "todos", part: "parte", none: "nenhum" };
  const nice = (code) => PT[code] ?? String(code).replace(/_/g, " ");

  // ---------------- state ----------------
  let reviewer = null;
  let answers = null;   // { screening: {id: {...}}, extraction: {"id|field": {...}}, relationships: {n: {...}} }
  const ui = { tab: "screening", sIdx: 0, pIdx: 0, rIdx: 0, round: "1" };

  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hx = (s) => window.HL.mark(esc(s));  // escape, then colour keyword groups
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
    ui.rIdx = firstPending(DATA.relationships.length, (i) => !answers.relationships[DATA.relationships[i].uid]);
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
    const eDone = ePapers.reduce((a, p) => a + p.fields.filter((f) => fieldDone(p.id, f.key)).length, 0);
    const r = DATA.relationships.filter((x) => relDone(x.uid)).length;
    return { s, eDone, eTotal, r };
  }
  function findField(pid, key) {
    return DATA.papers.find((p) => p.id === pid).fields.find((f) => f.key === key);
  }
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  // Is the correction of an "incorrect" answer complete? Returns "" if so, or what is missing.
  function correctionGap(f, a) {
    if (f.type === "single") return a.value && a.value !== f.value ? "" : "escolha o valor correto";
    if (f.type === "multi") return a.set && !sameSet(a.set, f.value) ? "" : "marque o conjunto correto";
    if (f.type === "list") return (a.flagged || []).length || Number(a.missing) > 0 ? "" : "marque itens errados ou quantos faltam";
    if (f.type === "number") return "value" in a && a.value !== f.value ? "" : "digite o número correto (vazio = não informado)";
    if (f.type === "present") return "";  // incorrect = this level/trait is not in the paper
    if (f.type === "absent") return "";   // incorrect = the paper does have this level
    if (f.type === "missed") return (a.ticked || []).length || Number(a.other) > 0 ? "" : "marque o que faltou";
    return a.error ? "" : "escolha o tipo de erro";
  }
  function fieldDone(pid, key) {
    const a = answers.extraction[pid + "|" + key];
    if (!a || !a.verdict) return false;
    const f = findField(pid, key);
    if (f.type === "present" && a.verdict === "correct" && (f.details || []).length) {
      const dv = a.details || {};
      return f.details.every((_, i) => dv[i]);
    }
    if (a.verdict !== "incorrect") return true;
    return !correctionGap(f, a);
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
  function render(keepScroll) {
    const y = window.scrollY;
    document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === ui.tab));
    updateCounts();
    const view = $("#view");
    if (ui.tab === "screening") view.innerHTML = renderScreening();
    else if (ui.tab === "extraction") view.innerHTML = renderExtraction();
    else if (ui.tab === "relationships") view.innerHTML = renderRelationship();
    else view.innerHTML = renderAgreement();
    window.scrollTo({ top: keepScroll ? y : 0 });
  }

  function choiceRow(name, options, current) {
    return `<div class="choices">` + options.map(([v, label]) =>
      `<button type="button" class="choice${current === v ? " sel" : ""}" data-set="${name}" data-val="${v}">${label}</button>`
    ).join("") + `</div>`;
  }

  // --- screening (blind)
  let draft = null; // unsaved answer of the current abstract
  // Screening asks the reviewer the same fields the model answers (03/12): region categories,
  // functional yes/no/unclear and functional forms. Inclusion uses the same rule as the model.
  const WA = new Set((DATA.screen_regions || {}).western_atlantic || []);
  const revIncludes = (a) => (a.regions || []).some((r) => WA.has(r)) && a.functional === "yes";
  function renderScreening() {
    const item = DATA.screening[ui.sIdx];
    if (!draft || draft.id !== item.id) {
      const saved = answers.screening[item.id] || {};
      draft = { id: item.id, regions: [...(saved.regions || [])], functional: saved.functional || "",
                forms: [...(saved.forms || [])], notes: saved.notes || "" };
    }
    const done = !!answers.screening[item.id];
    const c = counts();
    const codes = (DATA.screen_regions || {}).codes || [];
    const regBox = (list) => list.map(([v, l]) =>
      `<label><input type="checkbox" data-sreg="${v}"${draft.regions.includes(v) ? " checked" : ""}> ${esc(l)}</label>`).join("");
    const inc = draft.regions.length && draft.functional ? (revIncludes(draft) ? "entra" : "não entra") : "—";
    return `
      <div class="progress"><div style="width:${100 * c.s / DATA.screening.length}%"></div></div>
      <div class="card">
        <div class="meta"><span><span class="status-dot${done ? " done" : ""}"></span>${item.n} de ${DATA.screening.length}</span>
          <span>${esc(item.year)}</span><span>${esc(item.journal)}</span><span>${doiLink(item.doi)}</span></div>
        <h2>${hx(item.title)}</h2>
        <div class="abstract">${hx(item.abstract)}</div>
      </div>
      <div class="card">
        <div class="question">1. Onde os dados foram coletados? <span class="muted">(uma ou mais; como o modelo)</span></div>
        <div class="muted small">Contam para a inclusão:</div>
        <div class="checks">${regBox(codes.filter(([v]) => WA.has(v)))}</div>
        <div class="muted small" style="margin-top:6px">Não contam:</div>
        <div class="checks">${regBox(codes.filter(([v]) => !WA.has(v)))}</div>
        <div class="question">2. Usa alguma abordagem funcional? <span class="muted">(7/8/9)</span></div>
        <div class="help">Sim se aparece qualquer um: agrupa por grupo trófico ou dieta · usa atributos funcionais · calcula diversidade funcional · mede uma função (herbivoria, mordidas, excreção, bioerosão, produtividade) · discute o papel funcional das espécies. Uma menção basta.</div>
        ${choiceRow("functional", YNU, draft.functional)}
        <div class="question">3. Formas que aparecem <span class="muted">(todas; nenhuma marcada = nenhuma)</span></div>
        <div class="checks">${SCREEN_FORMS.map(([v, l]) =>
          `<label><input type="checkbox" data-form="${v}"${draft.forms.includes(v) ? " checked" : ""}> ${l}</label>`).join("")}</div>
        <div class="question">Inclusão calculada: <b>${inc}</b> <span class="muted small">(região que conta + funcional = sim)</span></div>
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
    if (!draft.regions.length) missing.push("região (ou \"não informado\")");
    if (!draft.functional) missing.push("abordagem funcional");
    if (missing.length) { toast("Falta responder: " + missing.join(", ") + ". Nada foi gravado.", true); return false; }
    answers.screening[draft.id] = { regions: draft.regions, functional: draft.functional, forms: draft.forms,
                                    include: revIncludes(draft) ? 1 : 0, notes: draft.notes,
                                    at: new Date().toISOString() };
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
      const done = x.fields.every((f) => fieldDone(x.id, f.key));
      return `<option value="${i}"${i === ui.pIdx ? " selected" : ""}>${done ? "✓ " : ""}${i + 1}. ${esc(x.title.slice(0, 80))}</option>`;
    }).join("");
    let lastGroup = null;
    const fields = p.fields.map((f) => {
      const head = f.group && f.group !== lastGroup ? `<h3 class="group">${esc(f.group)}</h3>` : "";
      lastGroup = f.group;
      return head + renderField(p, f);
    }).join("");
    const finding = p.main_finding ? `<div class="context-box"><span class="muted small">Achado principal (contexto, não validado):</span> ${hx(p.main_finding)}</div>` : "";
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
        <h2>${hx(p.title)}</h2>
        ${finding}
        ${fields}
      </div>
      <div class="navbar">
        <div class="left"><button class="ghost" data-nav="p-prev"${ui.pIdx === 0 ? " disabled" : ""}>◀ Artigo anterior</button></div>
        <div class="right"><button data-nav="p-next">Próximo artigo ▶</button></div>
      </div>`;
  }
  function currentPaper() { return papersInRound()[ui.pIdx]; }
  function exAnswer(k) {
    const key = currentPaper().id + "|" + k;
    return (answers.extraction[key] = answers.extraction[key] || {});
  }

  function showValue(f) {
    const empty = '<span class="muted">(vazio)</span>';
    if (f.type === "multi") {
      if (!f.value.length) return empty;
      return `<ul class="vals">${f.value.map((v) => `<li>${hx(nice(v))}
        ${f.evidences && f.evidences[v] ? `<div class="evidence">“${hx(f.evidences[v])}”</div>` : '<div class="gap">sem trecho</div>'}</li>`).join("")}</ul>`;
    }
    if (f.type === "list") {
      if (!f.value.length) return empty;
      return `<ul class="vals">${f.value.map((v) => `<li>${hx(nice(v))}</li>`).join("")}</ul>`;
    }
    if (f.type === "present") return '<span class="yes-tag">sim</span>';
    if (f.type === "absent") return '<span class="no-tag">não</span>';
    if (f.type === "missed") {
      return f.options.length ? `<span class="muted">O modelo disse "não" para: ${f.options.map((o) => esc(o[1])).join(" · ")}</span>`
        : '<span class="muted">O modelo marcou todos.</span>';
    }
    if (f.type === "number") return f.value === null || f.value === undefined ? '<span class="muted">não informado</span>' : esc(f.value);
    return f.value ? hx(f.type === "single" ? nice(f.value) : f.value) : empty;
  }

  function renderCorrection(f, a) {
    const k = esc(f.key);
    if (f.type === "single") {
      return `<label class="muted">Valor correto</label>
        <div class="choices">${f.options.map((o) =>
          `<button type="button" class="choice${a.value === o ? " sel" : ""}${o === f.value ? " model" : ""}" data-fix-single="${k}" data-val="${esc(o)}">${esc(nice(o))}</button>`).join("")}</div>`;
    }
    if (f.type === "multi") {
      const set = a.set || f.value;
      return `<label class="muted">Marque o conjunto correto (vem marcado o que o modelo disse)</label>
        <div class="checks">${f.options.map((o) =>
          `<label><input type="checkbox" data-fix-multi="${k}" value="${esc(o)}"${set.includes(o) ? " checked" : ""}> ${esc(nice(o))}</label>`).join("")}</div>`;
    }
    if (f.type === "list") {
      const flagged = a.flagged || [];
      return `<label class="muted">Marque os itens que NÃO estão no artigo (ou estão errados)</label>
        <div class="checks one">${f.value.map((v, i) =>
          `<label><input type="checkbox" data-fix-list="${k}" value="${i}"${flagged.includes(i) ? " checked" : ""}> ${esc(v)}</label>`).join("") ||
          '<span class="muted">o modelo não listou nenhum item</span>'}</div>
        <label class="muted" style="margin-top:6px">Quantos itens o modelo deixou de fora?</label>
        <input type="number" min="0" step="1" class="num-in" data-fix-missing="${k}" value="${esc(a.missing ?? 0)}">`;
    }
    if (f.type === "number") {
      return `<label class="muted">Número correto (deixe vazio se o artigo não informa)</label>
        <input type="number" min="0" step="1" class="num-in" data-fix-number="${k}" value="${esc(a.value ?? "")}">`;
    }
    if (f.type === "missed") {
      const ticked = a.ticked || [];
      return `<label class="muted">Marque o que está no artigo e o modelo deixou de fora</label>
        <div class="checks">${f.options.map(([key, label]) =>
          `<label><input type="checkbox" data-fix-missed="${k}" value="${esc(key)}"${ticked.includes(key) ? " checked" : ""}> ${esc(label)}</label>`).join("")}</div>
        ${f.allow_other ? `<label class="muted" style="margin-top:6px">Outros atributos que faltaram (quantos?)</label>
        <input type="number" min="0" step="1" class="num-in" data-fix-other="${k}" value="${esc(a.other ?? 0)}">` : ""}`;
    }
    return `<label class="muted">Tipo de erro</label>
      <div class="choices">${TEXT_ERRORS.map(([v, l]) =>
        `<button type="button" class="choice${a.error === v ? " sel" : ""}" data-fix-text="${k}" data-val="${v}">${l}</button>`).join("")}</div>`;
  }

  // each item listed under a "yes" level (group, metric, process...) gets its own verdict
  function renderDetails(f, a) {
    const dv = a.details || {};
    const pending = a.verdict === "correct" && f.details.some((_, i) => !dv[i]);
    return `<div class="details${pending ? " need" : ""}">
      <div class="muted small">Itens citados pelo modelo: avalie cada um</div>
      ${f.details.map((d, i) => `<div class="detail">
        <div>${hx(d.text)}</div>
        ${!d.evidence ? '<div class="gap">sem trecho</div>'
          : (d.evidence === f.evidence || (i > 0 && d.evidence === f.details[i - 1].evidence))
            ? '<div class="muted small">mesmo trecho acima</div>'
            : `<div class="evidence">“${hx(d.evidence)}”</div>`}
        <div class="verdicts">${VERDICTS.map(([v, l]) =>
          `<button type="button" class="v ${v}${dv[i] === v ? " sel" : ""}" data-det="${esc(f.key)}" data-i="${i}" data-val="${v}">${l}</button>`).join("")}</div>
      </div>`).join("")}
      ${pending ? '<div class="gap">Falta: avaliar cada item.</div>' : ""}
    </div>`;
  }

  function renderField(p, f) {
    const a = answers.extraction[p.id + "|" + f.key] || {};
    const gap = a.verdict === "incorrect" ? correctionGap(f, a) : "";
    return `
      <div class="field" id="f-${esc(f.key)}">
        <div class="label">${esc(f.label)}<div class="muted small">${esc(f.key)}</div></div>
        <div>
          ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
          <div class="value">${showValue(f)}</div>
          ${f.context ? `<div class="muted small">${hx(f.context)}</div>` : ""}
          ${f.evidence ? `<div class="evidence">“${hx(f.evidence)}”</div>` : ""}
          <div class="verdicts">${(f.type === "missed" ? MISSED_VERDICTS : VERDICTS).map(([v, l]) =>
            `<button type="button" class="v ${v}${a.verdict === v ? " sel" : ""}" data-ex="${esc(f.key)}" data-val="${v}">${l}</button>`).join("")}</div>
          ${a.verdict === "incorrect" && f.type === "present" ? `<div class="muted small">incorreto = não está no artigo</div>` : ""}
          ${f.type === "present" && (f.details || []).length && a.verdict !== "incorrect" ? renderDetails(f, a) : ""}
          ${a.verdict === "incorrect" && f.type === "absent" ? `<div class="muted small">incorreto = o artigo tem este nível</div>` : ""}
          ${a.verdict === "incorrect" && f.type !== "present" && f.type !== "absent" ? `<div class="fix${gap ? " need" : ""}">${renderCorrection(f, a)}
            ${gap ? `<div class="gap">Falta: ${gap}.</div>` : ""}</div>` : ""}
          <input type="text" class="note" data-note="${esc(f.key)}" placeholder="observação (opcional, não entra nas contas)" value="${esc(a.note || "")}">
        </div>
      </div>`;
  }

  // --- relationships
  function renderRelationship() {
    const r = DATA.relationships[ui.rIdx];
    const a = answers.relationships[r.uid] || {};
    const c = counts();
    const row = (k, v) => `<tr><th style="width:190px">${k}</th><td>${(v === null || v === undefined || v === "") ? '<span class="muted">—</span>' : hx(nice(v))}</td></tr>`;
    return `
      <div class="progress"><div style="width:${100 * c.r / DATA.relationships.length}%"></div></div>
      <div class="card">
        <div class="meta"><span><span class="status-dot${a.verdict ? " done" : ""}"></span>${r.n} de ${DATA.relationships.length}</span>
          <span>${doiLink(r.doi)}</span><span>${esc(r.id)}</span></div>
        <table>
          ${row("preditor", r.predictor)}${row("categoria do preditor", r.predictor_category)}
          ${row("resposta", r.response)}${row("nível funcional da resposta", r.response_level)}
          ${row("direção", r.direction)}${row("significância", r.significance)}${row("estatística", r.statistic)}
          ${row("escala", r.scale)}${row("região", r.region)}
          ${row("espécies envolvidas", r.species_scope)}${row("nº de espécies", r.n_species)}${row("táxons", r.taxa)}
          ${row("dados para metanálise", r.meta_available)}${row("onde", r.meta_where)}
        </table>
        <div class="evidence" style="margin-top:10px">“${hx(r.evidence)}”</div>
        <div class="question">Veredito</div>
        <div class="verdicts">${VERDICTS.map(([v, l]) =>
          `<button type="button" class="v ${v}${a.verdict === v ? " sel" : ""}" data-rel="${esc(r.uid)}" data-val="${v}">${l}</button>`).join("")}</div>
        ${a.verdict === "incorrect" ? renderRelCorrection(r, a) : ""}
        <input type="text" class="note" id="r-note" value="${esc(a.note || "")}" placeholder="observação (opcional, não entra nas contas)">
      </div>
      <div class="navbar">
        <div class="left"><button class="ghost" data-nav="r-prev"${ui.rIdx === 0 ? " disabled" : ""}>◀ Anterior</button>
          <button class="ghost" data-nav="r-pending">Próxima pendente</button></div>
        <div class="right"><button data-nav="r-save">Salvar &amp; avançar ▶</button></div>
      </div>`;
  }
  // a.wrong = {part: true (free parts) | "correct value" (categorical parts)}
  function relGap(r, a) {
    const wrong = a.wrong || {};
    const parts = Object.keys(wrong);
    if (!parts.length) return "marque qual parte está errada";
    const enumParts = new Set(REL_PARTS.filter((x) => x[2]).map((x) => x[0]));
    const noValue = parts.filter((k) => enumParts.has(k) && (wrong[k] === true || wrong[k] === r[k]));
    const label = (k) => REL_PARTS.find((x) => x[0] === k)[1];
    return noValue.length ? "escolha o valor correto de: " + noValue.map(label).join(", ") : "";
  }
  // relationship answers are keyed by a stable uid (paper + position), not by the sample number
  function relDone(uid) {
    const a = answers.relationships[uid];
    if (!a || !a.verdict) return false;
    return a.verdict !== "incorrect" || !relGap(DATA.relationships.find((x) => x.uid === uid), a);
  }
  function renderRelCorrection(r, a) {
    const wrong = a.wrong || {};
    const gap = relGap(r, a);
    return `<div class="fix${gap ? " need" : ""}">
      <label class="muted">Quais partes estão erradas?</label>
      ${REL_PARTS.map(([k, label, isEnum]) => `
        <div class="relpart">
          <label><input type="checkbox" data-rel-part="${k}"${k in wrong ? " checked" : ""}> ${label}:
            <span class="muted">${esc(nice(r[k] ?? "—"))}</span></label>
          ${isEnum && k in wrong ? `<div class="choices">${(DATA.rel_enums[k] || []).map((o) =>
            `<button type="button" class="choice${wrong[k] === o ? " sel" : ""}" data-rel-val="${k}" data-val="${esc(o)}">${esc(nice(o))}</button>`).join("")}</div>` : ""}
        </div>`).join("")}
      ${gap ? `<div class="gap">Falta: ${gap}.</div>` : ""}
    </div>`;
  }
  function saveRelationship() {
    const r = DATA.relationships[ui.rIdx];
    const a = answers.relationships[r.uid] || {};
    a.note = $("#r-note").value;
    if (!a.verdict) { toast("Escolha um veredito. Nada foi gravado.", true); return false; }
    if (a.verdict === "incorrect" && relGap(r, a)) { toast("Falta: " + relGap(r, a) + ".", true); return false; }
    a.at = new Date().toISOString();
    answers.relationships[r.uid] = a;
    persist();
    toast("Gravado.");
    return true;
  }

  // --- agreement
  function decodeModel() { return JSON.parse(atob(DATA.model_b64)); }
  // agreement on each screening field: WA yes/no, functional, each functional form
  function fieldAgreement(model) {
    const items = DATA.screening.filter((it) => answers.screening[it.id]);
    const row = (label, fn) => {
      const same = items.filter((it) => fn(answers.screening[it.id], model[it.id])).length;
      return `<tr><td>${label}</td><td class="num">${same}/${items.length}</td><td class="num">${pct(same / items.length)}</td></tr>`;
    };
    const hasWA = (regs) => (regs || []).some((r) => WA.has(r));
    const rows = [
      row("Atlântico Ocidental (alguma região que conta)", (a, m) => hasWA(a.regions) === hasWA(m.regions)),
      row("Funcional (sim / não / incerto)", (a, m) => a.functional === m.functional),
      ...SCREEN_FORMS.map(([v, l]) => row(`Forma: ${l}`, (a, m) => (a.forms || []).includes(v) === (m.forms || []).includes(v))),
    ];
    return `<table><tr><th>campo</th><th class="num">iguais</th><th class="num">%</th></tr>${rows.join("")}</table>`;
  }
  const pct = (x) => (x === null || isNaN(x)) ? "—" : (100 * x).toFixed(1) + "%";
  function renderAgreement() {
    const c = counts();
    let screening;
    if (c.s < DATA.screening.length) {
      screening = `<p>Você respondeu <b>${c.s} de ${DATA.screening.length}</b> abstracts. A concordância com o modelo
        aparece quando todos estiverem respondidos, para a triagem continuar cega.</p>`;
    } else {
      const model = decodeModel();
      let a = 0, b = 0, cc = 0, d = 0;
      const disagree = [];
      DATA.screening.forEach((it) => {
        const s = answers.screening[it.id];
        const rev = revIncludes(s) ? 1 : 0;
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
        <h3 style="margin-top:14px">Concordância campo a campo</h3>
        ${fieldAgreement(model)}
        <h3 style="margin-top:14px">Discordâncias na inclusão (${disagree.length})</h3>
        <table><tr><th>#</th><th>título</th><th>você (regiões / funcional)</th><th>modelo, maioria das 3 rodadas (regiões / funcional)</th></tr>
        ${disagree.map((x) => `<tr><td>${x.it.n}</td><td>${esc(x.it.title)}</td>
          <td>${esc((x.s.regions || []).join(", "))} / ${x.s.functional}</td><td>${esc(x.m.regions.join(", "))} / ${x.m.functional}
          <span class="muted small">(rodadas: ${x.m.include_runs.join("·")})</span></td></tr>`).join("")}</table>`;
    }

    // items differ between papers (levels/traits appear only when "yes"): aggregate by key
    const keyOf = (f) => f.key.startsWith("trait_other_") ? "trait_other" : f.key;
    const fields = [];
    const seen = new Set();
    DATA.papers.forEach((p) => p.fields.forEach((f) => {
      const k = keyOf(f);
      if (!seen.has(k)) { seen.add(k); fields.push({ key: k, label: k === "trait_other" ? "outros atributos" : f.label, group: f.group }); }
    }));
    const tally = (list) => {
      const t = { correct: 0, incorrect: 0, cant_tell: 0 };
      list.forEach((v) => { if (v && t[v] !== undefined) t[v]++; });
      const judged = t.correct + t.incorrect;
      return { ...t, acc: judged ? t.correct / judged : null };
    };
    const doneVerdict = (p, f) => fieldDone(p.id, f.key) ? answers.extraction[p.id + "|" + f.key].verdict : null;
    const rows = fields.map((f) => {
      const t = tally(DATA.papers.flatMap((p) => p.fields.filter((x) => keyOf(x) === f.key).map((x) => doneVerdict(p, x))));
      return `<tr><td>${esc(f.label)} <span class="muted small">${esc(f.group || "")}</span></td><td class="num">${t.correct}</td><td class="num">${t.incorrect}</td>
        <td class="num">${t.cant_tell}</td><td class="num">${pct(t.acc)}</td></tr>`;
    }).join("");
    const all = tally(DATA.papers.flatMap((p) => p.fields.map((f) => doneVerdict(p, f))));
    const rel = tally(DATA.relationships.map((r) => relDone(r.uid) ? answers.relationships[r.uid].verdict : null));
    const relParts = {};
    DATA.relationships.forEach((r) => {
      const a = answers.relationships[r.uid];
      if (a && a.verdict === "incorrect" && relDone(r.uid)) Object.keys(a.wrong).forEach((k) => { relParts[k] = (relParts[k] || 0) + 1; });
    });
    return `
      <div class="card"><h2>Triagem cega</h2>${screening}</div>
      <div class="card"><h2>Extração: acurácia por campo</h2>
        <p class="muted">% correto = correto / (correto + incorreto); "não dá para saber" fica fora. Só entram itens com a correção completa.</p>
        <table><tr><th>campo</th><th class="num">correto</th><th class="num">incorreto</th><th class="num">não dá</th><th class="num">% correto</th></tr>
        ${rows}
        <tr><th>todos</th><th class="num">${all.correct}</th><th class="num">${all.incorrect}</th><th class="num">${all.cant_tell}</th><th class="num">${pct(all.acc)}</th></tr></table>
      </div>
      <div class="card"><h2>Relações</h2>
        <div class="stats">
          <div class="stat"><div class="muted">conferidas</div><div class="big">${c.r}/${DATA.relationships.length}</div></div>
          <div class="stat"><div class="muted">% correto</div><div class="big">${pct(rel.acc)}</div></div>
          <div class="stat"><div class="muted">incorretas</div><div class="big">${rel.incorrect}</div></div>
        </div>
        ${Object.keys(relParts).length ? `<p class="muted">Partes erradas: ${REL_PARTS.filter(([k]) => relParts[k]).map(([k, l]) => `${l} ${relParts[k]}`).join(" · ")}</p>` : ""}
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
    if (t.dataset.set) { draft[t.dataset.set] = t.dataset.val; draft.notes = $("#s-notes").value; render(true); return; }
    if (t.dataset.sreg) {
      const v = t.dataset.sreg;
      draft.regions = t.checked ? [...new Set([...draft.regions, v])] : draft.regions.filter((x) => x !== v);
      draft.notes = $("#s-notes").value; render(true); return;
    }
    if (t.dataset.form) {
      const v = t.dataset.form;
      draft.forms = t.checked ? [...new Set([...draft.forms, v])] : draft.forms.filter((x) => x !== v);
      return;
    }
    if (t.dataset.ex) {
      const p = currentPaper(), key = p.id + "|" + t.dataset.ex;
      const a = answers.extraction[key] || {};
      a.verdict = t.dataset.val; a.at = new Date().toISOString();
      answers.extraction[key] = a; persist(); render(true); return;
    }
    if (t.dataset.det) {
      const a = exAnswer(t.dataset.det);
      a.details = a.details || {};
      a.details[t.dataset.i] = t.dataset.val;
      persist(); render(true); return;
    }
    if (t.dataset.fixSingle || t.dataset.fixText) {
      const k = t.dataset.fixSingle || t.dataset.fixText, a = exAnswer(k);
      if (t.dataset.fixSingle) a.value = t.dataset.val; else a.error = t.dataset.val;
      persist(); render(true); return;
    }
    if (t.dataset.fixMulti) {
      const k = t.dataset.fixMulti, a = exAnswer(k);
      const f = findField(currentPaper().id, k);
      const set = new Set(a.set || f.value);
      if (t.checked) set.add(t.value); else set.delete(t.value);
      a.set = f.options.filter((o) => set.has(o));
      persist(); render(true); return;
    }
    if (t.dataset.fixMissed) {
      const a = exAnswer(t.dataset.fixMissed);
      const set = new Set(a.ticked || []);
      if (t.checked) set.add(t.value); else set.delete(t.value);
      a.ticked = [...set];
      persist(); render(true); return;
    }
    if (t.dataset.fixList) {
      const a = exAnswer(t.dataset.fixList), i = Number(t.value);
      const fl = new Set(a.flagged || []);
      if (t.checked) fl.add(i); else fl.delete(i);
      a.flagged = [...fl].sort((x, y) => x - y);
      persist(); render(true); return;
    }
    if (t.dataset.rel) {
      const n = t.dataset.rel;
      const a = answers.relationships[n] || {};
      a.note = $("#r-note").value; a.verdict = t.dataset.val;
      if (a.verdict !== "incorrect") delete a.wrong;
      answers.relationships[n] = a; persist(); render(true); return;
    }
    if (t.dataset.relPart) {
      const r = DATA.relationships[ui.rIdx], a = answers.relationships[r.uid];
      a.wrong = a.wrong || {};
      if (t.checked) a.wrong[t.dataset.relPart] = true; else delete a.wrong[t.dataset.relPart];
      a.note = $("#r-note").value; persist(); render(true); return;
    }
    if (t.dataset.relVal) {
      const r = DATA.relationships[ui.rIdx], a = answers.relationships[r.uid];
      a.wrong[t.dataset.relVal] = t.dataset.val;
      a.note = $("#r-note").value; persist(); render(true); return;
    }
    if (t.dataset.nav) navigate(t.dataset.nav);
  });

  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (t.id === "round") { ui.round = t.value; ui.pIdx = 0; render(); }
    if (t.id === "paper-select") { ui.pIdx = Number(t.value); render(); }
    if (t.dataset && t.dataset.fixNumber) {
      const a = exAnswer(t.dataset.fixNumber);
      a.value = t.value === "" ? null : Math.max(0, parseInt(t.value, 10) || 0);
      persist(); render(true);
    }
    if (t.dataset && t.dataset.fixOther) {
      exAnswer(t.dataset.fixOther).other = Math.max(0, parseInt(t.value, 10) || 0);
      persist(); render(true);
    }
    if (t.dataset && t.dataset.fixMissing) {
      exAnswer(t.dataset.fixMissing).missing = Math.max(0, parseInt(t.value, 10) || 0);
      persist(); render(true);
    }
    if (t.dataset && t.dataset.note) { exAnswer(t.dataset.note).note = t.value; persist(); }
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
      const left = p.fields.filter((f) => !fieldDone(p.id, f.key)).length;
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
      const i = DATA.relationships.findIndex((x, k) => k > ui.rIdx && !answers.relationships[x.uid]?.verdict);
      const j = i >= 0 ? i : DATA.relationships.findIndex((x) => !answers.relationships[x.uid]?.verdict);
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
      const map = { "7": ["functional", "yes"], "8": ["functional", "no"], "9": ["functional", "unclear"] };
      if (map[ev.key]) { draft[map[ev.key][0]] = map[ev.key][1]; draft.notes = $("#s-notes").value; render(true); }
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

  // ---------------- highlight legend ----------------
  const HL_KEY = "revfd-validation::hl-off";
  const hlOff = new Set(storageGet(HL_KEY, []));
  function applyHl() {
    window.HL.GROUPS.forEach((g) => document.body.classList.toggle("hl-off-" + g.id, hlOff.has(g.id)));
    $("#legend").innerHTML = window.HL.GROUPS.map((g) =>
      `<button type="button" class="legend-chip${hlOff.has(g.id) ? " off" : ""}" data-hl="${g.id}" title="mostrar/ocultar">
        <mark class="hl hl-${g.id}">${g.label}</mark></button>`).join("");
  }
  $("#legend").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-hl]");
    if (!b) return;
    ev.stopPropagation();
    const id = b.dataset.hl;
    if (hlOff.has(id)) hlOff.delete(id); else hlOff.add(id);
    storageSet(HL_KEY, [...hlOff]);
    applyHl();
  });
  applyHl();
  window.addEventListener("beforeunload", () => { if (answers) persist(); });

  openLogin();
})();
