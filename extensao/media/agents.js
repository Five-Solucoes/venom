"use strict";
// Laterais da tela de agentes. A conversa do centro é a mesma do painel comum (chat.js).
{
  const hub = (a, x) => api.postMessage({ t: "hub", a, ...x }), P = { plus: "M8 3v10M3 8h10", folder: "M2 4h4l1.500 1.500H14V13H2z", graph: "M3 13V8M8 13V3M13 13V6", code: "M5.500 4.500 2 8l3.500 3.500M10.500 4.500 14 8l-3.500 3.500", left: "M2 3h12v10H2zM6 3v10", rightp: "M2 3h12v10H2zM10 3v10", fork: "M4 3v5a3 3 0 0 0 3 3h5M10 9l2.500 2-2.500 2M4 8v5", term: "M3 4l3.500 4L3 12M8 12h5", git: "M8 2v3.500M8 10.500V14M8 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z", win: "M2 3h12v10H2zM2 6h12", edit: "M3 13l1-3 7-7 2 2-7 7zM10 4l2 2", trash: "M3 4.500h10M6.500 4.500V3h3v1.500M4.500 4.500l.5 9h6l.5-9", wide: "M9 3h4v4M13 3 8.500 7.500M7 13H3V9M3 13l4.500-4.500", merge: "M4 3v10M4 8c5 0 6-1 8-4M12 8V4H8" }; Object.assign(PATHS, P);
  const label = (id, ic, text, a) => { const b = $(id); b.append(icon(ic), el("span", "", text)); b.onclick = () => hub(a); }, only = (id, ic, text, f) => { const b = $(id); b.append(icon(ic)); b.title = text; b.setAttribute("aria-label", text); b.onclick = f; };
  label("newchat", "plus", "Novo chat", "new"); label("addproj", "folder", "Adicionar projeto", "add"); P.plug = PATHS.plug = "M6 2v3M10 2v3M4 5h8v3a4 4 0 0 1-8 0zM8 12v2"; label("conf", "plug", "Conexões e modelos", "conf"); label("usage", "graph", "Uso dos modelos", "usage"); label("editor", "code", "Voltar ao editor", "editor");
  const fold = (k) => { document.body.classList.toggle(k); try { api.setState({ ...(api.getState() || {}), [k]: document.body.classList.contains(k) }); } catch {} }; for (const k of ["noleft", "noright"]) if (api.getState()?.[k]) document.body.classList.add(k);
  only("hideleft", "left", "Mostrar ou esconder os projetos", () => fold("noleft")); const thin = matchMedia("(max-width: 1050px)"); only("hideright", "rightp", "Mostrar ou esconder a coluna da direita", () => (thin.matches ? document.body.classList.toggle("peek") : fold("noright"))); thin.onchange = () => document.body.classList.remove("peek");
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "agora" : m < 60 ? m + "min" : m < 1440 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d"; }, SAY = { run: "Trabalhando", wait: "Esperando você", done: "Terminou" };
  let data = null, editing = false; const more = new Set();
  function tree() {
    if (!data || editing) return; const q = $("find").value.trim().toLowerCase(), t = $("tree"), top = t.scrollTop; t.textContent = "";
    for (const p of data.v) {
      const chats = q ? p.chats.filter((c) => c.title.toLowerCase().includes(q)) : p.chats; if (q && !chats.length && !p.name.toLowerCase().includes(q)) continue; const open = q || p.open;
      const h = el("div", "proj" + (p.of ? " copy" : "")), b = el("button", "row"), n = el("button", "flat plus"), busyIn = !open && p.chats.find((c) => c.state); b.append(icon(p.of ? "fork" : open ? "down" : "right"), el("span", "", p.name)); if (busyIn) b.append(el("i", "dot " + busyIn.state)); b.title = p.root; b.setAttribute("aria-expanded", !!open); b.onclick = () => { p.open = !p.open; hub("fold", { root: p.root, v: p.open }); tree(); }; n.append(icon("plus")); n.title = `Novo chat em ${p.name}`; n.setAttribute("aria-label", n.title); n.onclick = () => hub("new", { root: p.root }); h.append(b, n); t.append(h); if (!open) continue;
      const show = q || more.has(p.root) ? chats : chats.slice(0, 5); for (const c of show) { const r = el("button", "row chat" + (c.on ? " on" : "") + (p.of ? " in" : "")); r.append(el("i", "dot " + c.state), el("span", "", c.title || "Sem título"), el("small", "", ago(c.at))); r.title = c.title + (c.state ? ` (${SAY[c.state]})` : ""); if (c.on) r.setAttribute("aria-current", "true"); r.onclick = () => hub("chat", { root: p.root, id: c.id }); const w = el("div", "crow"), ed = el("button", "flat"), rm = el("button", "flat"); ed.append(icon("edit")); ed.title = "Renomear"; ed.setAttribute("aria-label", "Renomear conversa"); rm.append(icon("trash")); rm.title = "Apagar (vai para a lixeira)"; rm.setAttribute("aria-label", "Apagar conversa");
        ed.onclick = () => { const i = el("input", "ren"); i.value = c.title; i.setAttribute("aria-label", "Novo nome da conversa"); editing = true; let end = (ok) => { end = () => {}; editing = false; if (ok && i.value.trim() && i.value.trim() !== c.title) { c.title = i.value.trim(); hub("rename", { root: p.root, id: c.id, v: c.title }); } tree(); }; i.onkeydown = (e) => { if (e.key === "Enter") end(true); else if (e.key === "Escape") end(false); }; i.onblur = () => end(true); w.replaceChildren(i); i.focus(); i.select(); };
        rm.onclick = () => { if (rm.dataset.sure) return hub("forget", { root: p.root, id: c.id }); rm.dataset.sure = 1; rm.textContent = "Apagar?"; w.classList.add("sure"); w.onmouseleave = () => tree(); }; if (c.state === "run" || c.state === "wait") rm.hidden = true; w.append(r, ed, rm); t.append(w); }
      if (chats.length > show.length) { const m = el("button", "row chat mut", `Mais ${chats.length - show.length}`); m.onclick = () => { more.add(p.root); tree(); }; t.append(m); } if (!chats.length) t.append(el("div", "none", "Nenhum chat ainda"));
    }
    if (!t.children.length) t.append(el("div", "none", q ? "Nada encontrado" : "Adicione um projeto para começar.")); t.scrollTop = top;
  }
  $("find").oninput = tree;
  on.hub = (m) => { data = m; $("tname").textContent = m.title || "Novo chat"; $("tproj").textContent = m.project; tree(); fresh(); };
  // Chat novo: a caixa fica no centro, com o projeto em cima e os atalhos embaixo. No primeiro pedido, desce para o lugar de sempre.
  const box = $("box"), where = el("div"), quick = el("div"), who = el("button", "flat"), br = el("span"); where.id = "where"; quick.id = "quick"; br.id = "branch"; box.before(where); box.after(quick); where.append(who, br);
  who.onclick = () => showMenu(who, [...(data?.v || []).map((p) => ({ label: p.name, icon: p.of ? "fork" : "folder", hint: p.of ? "cópia de trabalho" : "", on: p.root === data.root, run: () => hub("new", { root: p.root }) })), null, { label: "Adicionar projeto…", icon: "plus", hint: "", run: () => hub("add") }]);
  const plan = el("button", "chip2"), par = el("button", "chip2"); const plano = () => { planning = !planning; labels(); mark(); input.focus(); }, mark = () => { plan.setAttribute("aria-pressed", planning); par.setAttribute("aria-pressed", inCopy); }; plan.append(icon("list"), el("span", "", "Planejar antes"), el("kbd", "", "Shift Tab")); plan.onclick = plano; par.append(icon("fork"), el("span", "", "Trabalhar em uma cópia")); par.title = "O agente mexe em uma cópia do projeto. Você traz o resultado quando quiser."; par.onclick = () => { inCopy = !inCopy; mark(); input.focus(); }; quick.append(plan, par);
  input.addEventListener("keydown", (e) => { if (e.key === "Tab" && e.shiftKey && !busy) { e.preventDefault(); plano(); } });
  { const old = labels; labels = () => { old(); mark(); }; }
  function fresh() {
    const on = !data?.title && !log.querySelector(".turn"); document.body.classList.toggle("fresh", on); $("hello")?.remove(); if (!on) return; const p = data?.v.find((x) => x.root === data.root), h = el("div"); h.id = "hello"; h.append(el("h1", "", data?.project ? "O que vamos fazer?" : "Adicione um projeto para começar")); log.prepend(h);
    who.replaceChildren(icon(p?.of ? "fork" : "folder"), el("span", "", data?.project || "Escolher projeto"), icon("down")); par.hidden = !data?.root || data.copy; if (par.hidden) inCopy = false; mark();
  }
  { const old = openTurn; openTurn = (...a) => { document.body.classList.remove("fresh"); $("hello")?.remove(); return old(...a); }; }
  // Ao trocar de conversa, a fila desta fica guardada com ela.
  on.park = () => { if (queue.length) { hub("park", { v: queue }); } queue = []; };
  on.newver = (m) => { const b = el("button", "yes", `Venom ${m.v} pronto. Recarregar`); b.onclick = () => hub("reload"); $("newver").replaceChildren(b); };
  // Coluna da direita: alterações, arquivos e terminais do agente. O que você abre aparece ali mesmo.
  const TABS = [["changes", "Alterações"], ["files", "Arquivos"], ["terms", "Terminais"]], tabs = {}; let tab = "changes", last = null, walk = null, termList = [], viewing = null;
  for (const [k, t] of TABS) { const b = (tabs[k] = el("button", "tab")); b.append(el("span", "", t), el("i", "tn")); b.setAttribute("role", "tab"); b.onclick = () => show(k); $("tabs").append(b); }
  function show(k) { tab = k; viewing = null; for (const [n, b] of Object.entries(tabs)) b.setAttribute("aria-selected", n === k); if (k === "files") hub("walk"); if (k === "terms") hub("terms"); paint(); }
  const act = (ic, text, x) => { const b = el("button", "row"); b.append(icon(ic), el("span", "", text)); b.onclick = () => hub(x); return b; };
  function paint() {
    const f = $("files"), a = $("acts"), l = $("links"), v = $("view"), y = f.scrollTop; document.body.classList.toggle("viewing", !!viewing); for (const x of [f, a, l]) x.textContent = ""; if (!viewing) v.textContent = ""; const m = last || {};
    if (tab === "files") {
      const s = el("input"), box = el("div"); s.id = "ffind"; s.type = "search"; s.placeholder = "Buscar arquivo"; s.setAttribute("aria-label", "Buscar arquivo"); const fill = () => { const q = s.value.trim().toLowerCase(), hit = (walk || []).filter((x) => x.toLowerCase().includes(q)); box.replaceChildren(...hit.slice(0, 200).map((x) => { const b = el("button", "row file"), i = x.lastIndexOf("/") + 1; b.append(icon("file"), el("span", "", x.slice(i)), el("small", "", x.slice(0, i))); b.title = x; b.onclick = () => hub("file", { v: x }); return b; })); if (hit.length > 200) box.append(el("div", "none", `e mais ${hit.length - 200}. Digite para filtrar.`)); if (!hit.length) box.append(el("div", "none", walk ? "Nenhum arquivo" : "Procurando…")); }; s.oninput = fill; f.append(s, box); fill(); return;
    }
    if (tab === "terms") { if (!termList.length) f.append(el("div", "none", "Nenhum terminal aberto pelo agente")); for (const t of termList) { const d = el("details", "tm"), h = el("summary"), p = el("pre", "", t.text || "(sem saída)"); h.append(el("i", "dot " + (t.on ? "run" : "")), el("span", "", t.command)); d.append(h, p); d.open = t.on; f.append(d); p.scrollTop = p.scrollHeight; } return void a.append(btn("no", "Abrir um terminal seu", () => hub("terminal"))); }
    if (m.files) {
      if (m.files.some((x) => !x.secret)) a.append(btn("yes", "Fazer commit", () => api.postMessage({ t: "commit" }))); if (m.copy) a.append(btn("no", "Trazer para o projeto", () => api.postMessage({ t: "bring" })));
      for (const x of m.files) { const b = el("button", "row file"), i = x.file.lastIndexOf("/"); b.append(el("span", "", x.file.slice(i + 1)), el("small", "", x.file.slice(0, i + 1)), counts(x.add, x.del)); b.title = `${x.file} (${x.state})`; b.disabled = x.secret; b.onclick = () => hub("diff", { v: x.file }); f.append(b); } if (m.more) f.append(el("div", "none", `e mais ${m.more}`)); if (!m.files.some((x) => !x.secret)) f.append(el("div", "none", m.files.length ? "O resto está salvo no Git" : "Tudo salvo no Git"));
    } else { f.append(el("div", "none", m.none || "Nenhum projeto aberto")); if (m.start) a.append(btn("yes", "Começar a guardar versões", () => api.postMessage({ t: "commit" }))); }
    if (m.files || m.start) l.append(act("term", "Abrir terminal", "terminal"), act("folder", "Abrir a pasta", "folder"), act("win", "Abrir no editor", "window")); f.scrollTop = y;
  }
  on.right = (m) => { last = m; br.textContent = m.branch || ""; const sum = (k) => (m.files || []).reduce((n, x) => n + x[k], 0); tabs.changes.querySelector(".tn").replaceChildren(...(m.files?.length ? [counts(sum("add"), sum("del"))] : [])); if (tab === "changes") paint(); else if (tab === "terms") hub("terms"); };
  on.walk = (m) => { walk = m.v; if (tab === "files" && !viewing) { const q = $("ffind")?.value; paint(); if (q) { $("ffind").value = q; $("ffind").oninput(); } } }; on.terms2 = (m) => { termList = m.v; if (tab === "terms") paint(); };
  { const old = on.terms; on.terms = (m) => { old(m); const n = m.v.filter((x) => x.on).length; tabs.terms.querySelector(".tn").textContent = n || ""; if (tab === "terms") hub("terms"); }; }
  // Arquivo ou alteração aberta: a coluna alarga e volta quando você fecha.
  on.pane = (m) => {
    const v = $("view"), h = el("div", "vh"), x = el("button", "flat"), e = el("button", "flat"), name = el("span", "", m.file); viewing = m; x.append(icon("x")); x.title = "Fechar (Esc)"; x.setAttribute("aria-label", "Fechar"); x.onclick = shut; e.append(icon("wide")); e.title = "Abrir no editor"; e.setAttribute("aria-label", e.title); e.onclick = () => (m.kind === "diff" ? hub("diff", { v: m.file, big: true }) : hub("file", { v: m.file, edit: true })); name.title = m.file; h.append(name, ...(m.kind === "diff" ? [counts(m.d.add, m.d.del)] : []), el("i", "gap"), e, x);
    const body = m.kind === "diff" ? diffView(m.d) : el("pre", "filev", m.v); v.replaceChildren(h, body); paint(); x.focus({ preventScroll: true });
  };
  function shut() { viewing = null; paint(); }
  { const old = on.clear; on.clear = (m) => { old(m); inCopy = false; walk = null; termList = []; show("changes"); }; } show("changes");
  addEventListener("keydown", (e) => { if (e.key === "Escape" && viewing && !openMenu) shut(); });
  addEventListener("keydown", (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "n") { e.preventDefault(); hub("new"); } });
}
