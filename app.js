/* Local reader for reviewing the METHODS extraction (built by scripts/15_build_methods_review.py).
 * Answers live in localStorage of this browser; export/import as JSON. No server. */
window.startReviewApp = () => {
  const D = window.REVIEW_DATA;
  const KEY = "revfd_metodos_review_v1", UI = "revfd_metodos_ui_v1";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) || f; } catch (e) { return f; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

  let A = load(KEY, {});           // {paperId: {items: {key: {v, fix}}, note, at}}
  let ui = load(UI, { g: 0, p: 0, hide: false });
  const save = () => { if (!store(KEY, A)) toast("Não consegui salvar neste navegador: exporte as respostas."); };
  const saveUi = () => store(UI, ui);

  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2200); }

  const ans = (pid) => (A[pid] ||= { items: {}, note: "" });
  function status(pid) {
    const p = D.papers[pid], a = A[pid];
    if (!a) return "";
    const n = p.items.filter((it) => a.items[it.k]?.v).length;
    return n === 0 ? "" : n === p.items.length ? "done" : "part";
  }

  // ---------- header ----------
  function header() {
    const nav = $("#groups");
    nav.innerHTML = "";
    D.groups.forEach((g, i) => {
      const done = g.ids.filter((id) => status(id) === "done").length;
      const b = document.createElement("button");
      b.className = ui.g === i ? "on" : "";
      b.innerHTML = `${esc(g.name)}<span class="n">${done}/${g.ids.length}</span>`;
      b.onclick = () => { ui.g = i; ui.p = 0; saveUi(); render(); };
      nav.appendChild(b);
    });
    const s = document.createElement("button");
    s.className = ui.g === -1 ? "on" : "";
    s.textContent = "Resumo";
    s.onclick = () => { ui.g = -1; saveUi(); render(); };
    nav.appendChild(s);
    legend();
    $("#btn-unseen").hidden = !!D.public;
    $("#who").textContent = ui.name ? "Revisor: " + ui.name : "";
    $("#btn-unseen").textContent = ui.hide ? "Texto não enviado: oculto" : "Texto não enviado: visível";
    document.body.classList.toggle("hide-unseen", !!ui.hide);
  }

  // ---------- paper view ----------
  function paperView() {
    const g = D.groups[ui.g], pid = g.ids[ui.p], p = D.papers[pid], a = ans(pid);
    const view = $("#view");
    view.innerHTML = `<section class="side"></section><article class="text">${p.html}</article>`;
    const side = $(".side", view);
    if (window.HL) window.HL.apply($(".text", view));

    // one plain selector (user, 08/12: no row of 60 buttons)
    const nav = document.createElement("div");
    nav.className = "papers";
    const mark = { done: "✓ ", part: "… " };
    nav.innerHTML = `<button class="ghost" data-d="-1" title="anterior (Ctrl+←)">←</button><select aria-label="Artigo">${
      g.ids.map((id, i) => `<option value="${i}" ${i === ui.p ? "selected" : ""}>${mark[status(id)] || ""}${i + 1} · ${esc(D.papers[id].title.slice(0, 70))}</option>`).join("")
    }</select><button class="ghost" data-d="1" title="próximo (Ctrl+→)">→</button>`;
    $("select", nav).onchange = (e) => { ui.p = +e.target.value; saveUi(); render(); };
    nav.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => move(+b.dataset.d)));
    side.appendChild(nav);

    const pool = p.group === "include" ? "selecionado" : "ambíguo";
    side.insertAdjacentHTML("beforeend", `<div class="meta">
      <h2>${esc(p.title)}</h2>
      <div class="sub">${esc(p.journal)} ${esc(p.year)} · ${p.doi ? `<a href="https://doi.org/${esc(p.doi)}" target="_blank">${esc(p.doi)}</a>` : "sem DOI"} · <code>${p.id}</code></div>
      <div style="margin-top:4px"><span class="tag">${pool}</span>
      <span class="tag ${p.gate ? "yes" : "no"}">gate do modelo: ${p.gate ? "segue para resultados e relações" : "para aqui"}</span></div></div>`);

    let grp = "";
    p.items.forEach((it) => {
      if (it.grp !== grp) { grp = it.grp; side.insertAdjacentHTML("beforeend", `<h3 class="grp">${esc(grp)}</h3>`); }
      side.appendChild(itemCard(pid, it, a));
    });

    side.insertAdjacentHTML("beforeend", `<h3 class="grp">Observação (opcional)</h3>`);
    const ta = document.createElement("textarea");
    ta.value = a.note || "";
    ta.placeholder = "ex.: o artigo é sobre comportamento, não funcional";
    ta.oninput = () => { a.note = ta.value; a.at = new Date().toISOString(); save(); };
    side.appendChild(ta);

    const nx = document.createElement("div");
    nx.className = "verd";
    nx.style.marginTop = "12px";
    nx.innerHTML = `<button class="ghost" id="prev">← anterior</button><button id="next">próximo →</button>`;
    side.appendChild(nx);
    $("#prev", nx).onclick = () => move(-1);
    $("#next", nx).onclick = () => move(1);
  }

  function move(d) {
    const g = D.groups[ui.g];
    let p = ui.p + d;
    if (p < 0 || p >= g.ids.length) {
      const ng = ui.g + d;
      if (ng < 0 || ng >= D.groups.length) return;
      ui.g = ng; p = d > 0 ? 0 : D.groups[ng].ids.length - 1;
    }
    ui.p = p; saveUi(); render();
    $(".side").scrollTop = 0;
  }

  function itemCard(pid, it, a) {
    const r = a.items[it.k] || {};
    const el = document.createElement("div");
    el.className = "item " + ({ ok: "ok", wrong: "bad", unk: "unk" }[r.v] || "");
    const missed = it.k.endsWith("_missed");
    el.innerHTML = `<div class="lab">${esc(it.label)}${infoTip(it)}</div><div class="model">${esc(it.model)}</div>`;
    it.ev.forEach((e) => {
      const q = document.createElement("span");
      const off = e.a === "-";  // public version: the quote is in the full text, which is not shipped
      q.className = "q" + (off ? " off" : e.a ? "" : " nf");
      q.textContent = "“" + e.t + "”";
      if (off) q.title = "Trecho do texto completo (não incluído na versão online): confira no artigo pelo DOI";
      else if (e.a) q.onclick = () => jump(e.a);
      el.appendChild(q);
    });
    if (!it.ev.length && !missed) el.insertAdjacentHTML("beforeend", `<span class="q nf" style="font-style:italic">sem trecho citado</span>`);

    const labels = missed ? [["ok", "nenhum faltou"], ["wrong", "faltou"], ["unk", "não dá para saber"]]
                          : [["ok", "certo"], ["wrong", "errado"], ["unk", "não dá para saber"]];
    const v = document.createElement("div");
    v.className = "verd";
    labels.forEach(([val, lab]) => {
      const b = document.createElement("button");
      b.className = ({ ok: "ok", wrong: "bad", unk: "unk" }[val]) + (r.v === val ? " on" : "");
      b.textContent = lab;
      b.onclick = () => {
        const cur = a.items[it.k] || {};
        a.items[it.k] = cur.v === val ? {} : { ...cur, v: val };
        a.at = new Date().toISOString(); save();
        el.replaceWith(itemCard(pid, it, a)); header(); refreshNav();
      };
      v.appendChild(b);
    });
    el.appendChild(v);

    if (r.v === "wrong" && it.opts && it.opts.length) {
      const fx = document.createElement("div");
      fx.className = "fix";
      if (it.multi) {
        fx.insertAdjacentHTML("beforeend", missed ? "Quais faltaram: " : "Valores corretos: ");
        const sel = new Set(r.fix ?? (missed ? [] : it.mv || []));
        it.opts.forEach(([val, lab]) => {
          const l = document.createElement("label");
          l.innerHTML = `<input type="checkbox" ${sel.has(val) ? "checked" : ""}> ${esc(lab)}`;
          $("input", l).onchange = (e) => {
            e.target.checked ? sel.add(val) : sel.delete(val);
            a.items[it.k] = { ...a.items[it.k], fix: [...sel] }; save();
          };
          fx.appendChild(l);
        });
      } else {
        fx.innerHTML = `Valor correto: <select><option value="">—</option>${it.opts.map(([val, lab]) =>
          `<option value="${esc(val)}" ${r.fix === val ? "selected" : ""} ${val === it.mv ? "disabled" : ""}>${esc(lab)}</option>`).join("")}</select>`;
        $("select", fx).onchange = (e) => { a.items[it.k] = { ...a.items[it.k], fix: e.target.value }; save(); };
      }
      el.appendChild(fx);
    }
    return el;
  }

  // "i" next to the label: hovering (or focusing) it lists every option the model had for this field
  function infoTip(it) {
    if (!it.info || !it.info.length) return "";
    const chosen = new Set([].concat(it.mv ?? []).filter(Boolean));
    if (it.k.startsWith("lv:")) chosen.add(it.k.slice(3));
    if (it.k.startsWith("tr:")) chosen.add(it.k.slice(3));
    if (it.k.startsWith("tro:")) chosen.add("other_traits");
    const li = it.info.map(([v, lab]) => `<li class="${chosen.has(v) ? "pick" : ""}">${esc(lab)}</li>`).join("");
    return ` <span class="info" tabindex="0" aria-label="opções do modelo">i<span class="tip" role="tooltip">` +
      `<b>Opções que o modelo tinha</b>${it.info_note ? `<p>${esc(it.info_note)}</p>` : ""}<ul>${li}</ul>` +
      `${chosen.size ? `<p class="leg">em destaque: a escolha do modelo</p>` : ""}</span></span>`;
  }

  // the tip is position:fixed (the side column scrolls and would clip it): place it next to the icon, inside the window
  function placeTip(e) {
    const info = e.target.closest && e.target.closest(".info");
    if (!info) return;
    const tip = info.querySelector(".tip"), r = info.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 16);
    tip.style.width = w + "px";
    tip.style.left = Math.max(8, Math.min(r.left - 10, window.innerWidth - w - 8)) + "px";
    const h = Math.min(360, tip.scrollHeight || 360);
    tip.style.top = (r.bottom + 2 + h > window.innerHeight ? Math.max(8, r.top - 2 - h) : r.bottom + 2) + "px";
  }
  document.addEventListener("mouseover", placeTip);
  document.addEventListener("focusin", placeTip);

  // colour legend: click a group to switch its colour off/on (remembered in this browser)
  const HL_OFF = "revfd_metodos_hl_off";
  const hlOff = new Set(load(HL_OFF, []));
  function legend() {
    const L = $("#legend");
    if (!L || !window.HL) return;
    window.HL.GROUPS.forEach((g) => document.body.classList.toggle("hl-off-" + g.id, hlOff.has(g.id)));
    L.innerHTML = `<span class="sub">Cores:</span>` + window.HL.GROUPS.map((g) =>
      `<button type="button" class="chip${hlOff.has(g.id) ? " off" : ""}" data-hl="${g.id}" title="ligar/desligar">` +
      `<span class="hl hl-${g.id}">${esc(g.label)}</span></button>`).join("");
    L.onclick = (ev) => {
      const b = ev.target.closest("[data-hl]");
      if (!b) return;
      hlOff.has(b.dataset.hl) ? hlOff.delete(b.dataset.hl) : hlOff.add(b.dataset.hl);
      store(HL_OFF, [...hlOff]); legend();
    };
  }

  function refreshNav() {
    const g = D.groups[ui.g], o = document.querySelector(".papers option:checked");
    if (o) o.textContent = ({ done: "✓ ", part: "… " }[status(g.ids[ui.p])] || "") + (ui.p + 1) + " · " + D.papers[g.ids[ui.p]].title.slice(0, 70);
  }

  function jump(id) {
    const t = document.getElementById(id);
    if (!t) return;
    if (t.closest(".unseen") && ui.hide) { ui.hide = false; saveUi(); header(); }
    t.scrollIntoView({ behavior: "smooth", block: "center" });
    const target = t.tagName === "MARK" ? t : t.parentElement;
    target.classList.add("flash");
    setTimeout(() => target.classList.remove("flash"), 1800);
  }

  // ---------- summary ----------
  const FAM2 = { "smp:": "Métodos de amostragem (cada um)", "pred:": "Preditores ecológicos (cada um)",
    "hist:": "Variáveis históricas (cada uma)", "hab:": "Habitats (cada um)", "prov:": "Províncias (cada uma)",
    "coord:": "Coordenadas (cada uma)", "fq:": "Perguntas funcionais (cada uma)" };
  const FAMILY = (k) => Object.keys(FAM2).find((p) => k.startsWith(p)) ? FAM2[Object.keys(FAM2).find((p) => k.startsWith(p))]
    : k.startsWith("reg:") ? "Regiões (cada uma)" : k.startsWith("loc:") ? "Localidades (cada uma)"
    : k.startsWith("lvi:") ? "Itens dos níveis (cada um)" : k.startsWith("lv:") ? "Níveis marcados (cada um)"
    : k.startsWith("tr:") || k.startsWith("tro:") ? "Traços marcados (cada um)" : null;
  function summary() {
    const rows = new Map(), conf = [];
    let gateN = 0, gateOk = 0, papersDone = 0;
    const ELIG = new Set(["trait_based_comparison", "functional_or_trophic_groups", "diet_or_trophic_role", "process_or_flux", "life_history_as_species_trait"]);
    for (const g of D.groups) for (const pid of g.ids) {
      const p = D.papers[pid], a = A[pid];
      if (!a) continue;
      if (status(pid) === "done") papersDone++;
      for (const it of p.items) {
        const r = a.items[it.k];
        if (!r?.v) continue;
        const name = FAMILY(it.k) || it.label;
        const row = rows.get(name) || { ok: 0, wrong: 0, unk: 0 };
        row[r.v]++; rows.set(name, row);
      }
      const e = a.items.elig, w = a.items.wa;
      if (e?.v && w?.v && e.v !== "unk" && w.v !== "unk") {
        const ei = p.items.find((x) => x.k === "elig"), wi = p.items.find((x) => x.k === "wa");
        const basis = e.v === "ok" ? ei.mv : e.fix, wa = w.v === "ok" ? wi.mv : w.fix;
        if (basis && wa) {
          gateN++;
          const truth = ELIG.has(basis) && (wa === "all" || wa === "part");
          if (truth === p.gate) gateOk++;
        }
        if (e.v === "wrong" && e.fix) conf.push([ei.mv, e.fix, pid]);
      }
    }
    const pct = (a, b) => b ? Math.round(100 * a / b) + "%" : "—";
    let h = `<div class="summary"><h2>Resumo</h2><p>${papersDone} artigos com todos os itens respondidos, de ${Object.keys(D.papers).length}.</p>
      <h3>Decisão final do gate (elegibilidade + área de estudo)</h3>
      <p>${gateOk} de ${gateN} certas (${pct(gateOk, gateN)}); conta só artigos com os dois itens julgados e, quando errados, corrigidos.</p>
      <h3>Por item</h3><table><tr><th>Item</th><th>certo</th><th>errado</th><th>não dá</th><th>% certo</th></tr>`;
    for (const [name, r] of rows) h += `<tr><td>${esc(name)}</td><td class="num">${r.ok}</td><td class="num">${r.wrong}</td><td class="num">${r.unk}</td><td class="num">${pct(r.ok, r.ok + r.wrong)}</td></tr>`;
    h += `</table>`;
    if (conf.length) {
      h += `<h3>Elegibilidade: modelo → correção</h3><table><tr><th>Modelo</th><th>Correto</th><th>Artigo</th></tr>`;
      for (const [m, f, pid] of conf) h += `<tr><td>${esc(m)}</td><td>${esc(f)}</td><td><code>${pid}</code></td></tr>`;
      h += `</table>`;
    }
    h += `<p class="sub">Versão dos dados: ${esc(D.version)}</p></div>`;
    $("#view").innerHTML = h;
  }

  function render() {
    if (ui.g >= D.groups.length) ui.g = 0;
    header();
    ui.g === -1 ? summary() : paperView();
  }

  // ---------- actions ----------
  $("#btn-unseen").onclick = () => { ui.hide = !ui.hide; saveUi(); header(); };
  $("#btn-export").onclick = () => {
    const blob = new Blob([JSON.stringify({ app: "revisao_metodos", reviewer: ui.name || "", data_version: D.version, exported_at: new Date().toISOString(), answers: A }, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const who = (ui.name || "revisor").normalize("NFD").replace(/[^\w-]+/g, "_");
    a.download = `revisao_metodos_${who}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    toast("Arquivo exportado.");
  };
  $("#btn-import").onclick = () => $("#file").click();
  $("#file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      for (const [pid, x] of Object.entries(d.answers || {})) {
        const cur = A[pid];
        if (!cur || (x.at || "") > (cur.at || "")) A[pid] = x;
      }
      save(); render(); toast("Respostas importadas.");
    } catch (err) { toast("Arquivo inválido."); }
    e.target.value = "";
  };
  document.addEventListener("keydown", (e) => {
    if (e.target.matches("textarea, input, select")) return;
    if (e.ctrlKey && e.key === "ArrowRight") { e.preventDefault(); move(1); }
    if (e.ctrlKey && e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
  });
  $("#who").onclick = askName;
  function askName() {
    const n = prompt("Seu nome (vai no arquivo exportado):", ui.name || "");
    if (n !== null && n.trim()) { ui.name = n.trim(); saveUi(); header(); }
  }
  render();
  if (!ui.name) askName();
};
