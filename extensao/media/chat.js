"use strict";
const api = acquireVsCodeApi(), $ = (i) => document.getElementById(i), log = $("log"), input = $("in"), go = $("go");
let cur = null, raw = "", busy = false, t0 = 0, tick, ctxMax = 0; const tools = new Map();
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const near = () => log.scrollHeight - log.scrollTop - log.clientHeight < 80, down = () => (log.scrollTop = log.scrollHeight);
// Cada pedido abre um bloco: o pedido fica preso no topo enquanto você rola a resposta dele.
let turn = null, clock = 0, todo = null;
const now = () => clock || Date.now(); // ao reabrir uma conversa, vale a hora em que aconteceu
const add = (e) => { $("empty")?.remove(); const end = near(); (turn || log).append(e); if (end) down(); return e; };
const PATHS = { folder: "M2 4h4l1.5 1.5H14V13H2z", image: "M2.5 3.5h11v9h-11zM2.5 10.5l3-3 3 3 2-2 3 3M10.6 6.2h.01", up: "M8 13V3M3.5 7.5 8 3l4.5 4.5", down: "M4 6l4 4 4-4", right: "M6 4l4 4-4 4", check: "M3.5 8.5l3 3 6-7", x: "M4 4l8 8M12 4l-8 8", file: "M4 2h5l3 3v9H4zM9 2v3h3", agent: "M5 5.5c-3.5 0-3.5 5 0 5 2.5 0 3.5-5 6-5 3.5 0 3.5 5 0 5-2.5 0-3.5-5-6-5z", eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 6.5v3M6.5 8h3", list: "M6 4h7M6 8h7M6 12h7M3 4h.01M3 8h.01M3 12h.01", clock: "M8 4.5V8l2.5 1.5M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0z", back: "M6 4 3 7l3 3M3 7h6.5a3.5 3.5 0 0 1 0 7H7", term: "M3 5l3 3-3 3M8 11h5", hand: "M8 2v7M8 12.5v.01", add: "M8 3v10M3 8h10", copy: "M6 5h7v8H6zM10 5V3H3v8h3", mic: "M8 2a2 2 0 0 0-2 2v4a2 2 0 0 0 4 0V4a2 2 0 0 0-2-2zM3.5 7.5a4.5 4.5 0 0 0 9 0M8 12v2.5", sound: "M3 6.2v3.6h2.4L8.6 12.5V3.5L5.4 6.2zM11 6a3 3 0 0 1 0 4M12.7 4.2a5.5 5.5 0 0 1 0 7.6" };
function icon(n) { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path"); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", PATHS[n]); s.append(p); return s; }
const stick = (f) => { const end = log.scrollHeight - log.scrollTop - log.clientHeight < 80; f(); if (end) log.scrollTop = log.scrollHeight; };
function inline(p, s) { for (const x of s.split(/(\*\*(?:`[^`\n]*`|[^*\n])+\*\*|`[^`\n]+`)/)) { if (/^`.+`$/.test(x)) p.append(el("code", "", x.slice(1, -1))); else if (/^\*\*.+\*\*$/.test(x)) { const b = el("strong"); inline(b, x.slice(2, -2)); p.append(b); } else p.append(x); } }
function render(box, s) {
  box.textContent = "";
  s.split(/(```[^\n]*\n[\s\S]*?(?:```|$))/).forEach((part) => {
    const m = /^```([^\n]*)\n([\s\S]*?)(?:```)?$/.exec(part);
    if (m) { const w = el("div", "code"), h = el("div", "codebar"), code = m[2].replace(/\n$/, ""); h.append(el("span", "", m[1] || "código")); for (const [n, t] of [["Copiar", "copy"], ["Inserir", "insert"]]) { const b = el("button", "link", n); b.onclick = () => api.postMessage({ t, v: code }); h.append(b); } w.append(h, el("pre", "", code)); box.append(w); return; }
    let ul = null;
    for (const line of part.split("\n")) {
      const li = /^\s*(?:[-*]|\d+\.)\s+(.*)/.exec(line), hd = /^#{1,4}\s+(.*)/.exec(line);
      if (li) { ul ??= box.appendChild(el(/^\s*\d/.test(line) ? "ol" : "ul")); inline(ul.appendChild(el("li")), li[1]); continue; }
      ul = null; if (!line.trim()) continue; inline(box.appendChild(el(hd ? "h2" : "p")), hd ? hd[1] : line);
    }
  });
}
function state(text) { $("state").hidden = !text; if (text) $("state").dataset.t = text; show(); }
function show() { const s = Math.round((Date.now() - t0) / 1000); $("stateText").textContent = ($("state").dataset.t || "") + (busy && s > 2 ? ` ${s < 60 ? s + " s" : Math.floor(s / 60) + " min " + (s % 60) + " s"}` : ""); }
function setBusy(v) { busy = v; input.placeholder = v ? "Mande mais: Enter põe na fila, Ctrl+Enter manda agora" : "Peça, planeje ou cite com @"; $("mode").disabled = $("which").disabled = v; closeMenu(); clearInterval(tick); if (v) { t0 = Date.now(); tick = setInterval(show, 1000); state("Lendo o pedido…"); } else { state(""); thoughtEnd(); cur = null; document.querySelectorAll(".approve:not(.done):not(.plan)").forEach((c) => finish(c, "Cancelado")); } ready(); }
function finish(card, text) { card.classList.add("done"); card.querySelector(".acts")?.replaceWith(el("div", "verdict", text)); }
function openTurn(v, id, small) {
  turn = null; const t = el("section", "turn"), w = el("div", "mewrap"), me = el("div", "me" + (small ? " small" : "")), tx = el("div", "tx", v); me.append(tx); w.append(me); t.append(w); t.dataset.turn = id || ""; add(t); turn = t; down(); if (tx.scrollHeight > tx.clientHeight + 2) { me.classList.add("long"); tx.title = "Mostrar tudo"; tx.onclick = () => me.classList.toggle("open"); }
}
let pics = [];
let atts = [];
function toast(v, bad) { const d = el("div", "toast" + (bad ? " bad" : ""), v); d.setAttribute("role", "status"); $("box").before(d); setTimeout(() => d.remove(), bad ? 9000 : 5000); }
const kb = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1).replace(".", ",")} MB`);
function attChip(x, i) { const b = el("button", "att"), t = el("span"); t.append(el("b", "", x.name), el("small", "", x.secret ? `${kb(x.size)} · protegido` : kb(x.size))); b.append(icon("file"), t, icon("x")); b.title = `${x.path}\n${x.secret ? "O agente só sabe o caminho. O conteúdo não é lido nem enviado, e o arquivo ficou fora do Git.\n" : ""}Clique para tirar da mensagem. O arquivo continua no projeto.`; b.setAttribute("aria-label", `Tirar ${x.name} da mensagem`); b.onclick = () => { atts.splice(i, 1); drawPics(); }; return b; }
// Imagem vira anexo de tela. Qualquer outro arquivo é copiado para o projeto.
async function addFiles(files, root) {
  const all = [...files], pic = root ? [] : all.filter((f) => /^image\/(?!svg)/.test(f.type)), rest = all.filter((f) => !pic.includes(f)); if (pic.length) await addPics(pic); if (!rest.length) return; const out = [], big = [];
  for (const f of rest.slice(0, 20)) { if (f.size > 50 * 1048576) { big.push(`${f.name}: passa de 50 MB`); continue; } try { out.push({ name: f.name, data: await f.arrayBuffer() }); } catch { big.push(`${f.name}: não consegui ler. Para uma pasta, use Adicionar projeto.`); } }
  if (big.length) on.attached({ ok: [], bad: big }); if (out.length) api.postMessage({ t: "attach", files: out, root: !!root });
}
function dropped(e, root) { const d = e.dataTransfer; if (!d) return; if (d.files?.length) return addFiles(d.files, root); const l = (d.getData("application/vnd.code.uri-list") || d.getData("text/uri-list") || "").split(/\r?\n/).filter((x) => /^file:/.test(x)); if (l.length) api.postMessage({ t: "attach", uris: l, root: !!root }); }
function drawPics() { const p = $("pics"); p.hidden = !pics.length && !atts.length; p.replaceChildren(...atts.map(attChip), ...pics.map((x, i) => { const b = el("button"), m = el("img"); m.src = `data:${x.mime};base64,${x.data}`; m.alt = "Imagem anexada"; b.title = "Tirar esta imagem"; b.setAttribute("aria-label", b.title); b.onclick = () => { pics.splice(i, 1); drawPics(); }; b.append(m, icon("x")); return b; })); ready(); }
// Reduz a imagem antes de enviar: até 1600 px, em JPEG.
async function addPics(files) {
  for (const f of files) { if (!/^image\//.test(f.type) || pics.length >= 4) continue; const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }), m = new Image(); m.src = url; try { await m.decode(); } catch { continue; }
    const k = Math.min(1, 1600 / Math.max(m.naturalWidth, m.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(m.naturalWidth * k)); c.height = Math.max(1, Math.round(m.naturalHeight * k)); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height); pics.push({ mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.88).split(",")[1] }); }
  drawPics(); input.focus();
}
function ask(v, job) { input.value = ""; size(); setBusy(true); api.postMessage({ ...job, v }); }
// Fila: o que você manda durante uma tarefa espera a vez. Dá para furar a fila ou tirar.
let queue = [], hold = false;
function drawQueue() {
  const q = $("queue"); q.hidden = !queue.length; q.textContent = ""; if (!queue.length) return; const h = el("div", "qh"); h.append(el("span", "", hold ? "Fila pausada" : `${queue.length} na fila`)); if (hold) { const b = el("button", "flat", "Continuar"); b.onclick = () => { hold = false; next(); }; h.append(b); } q.append(h);
  queue.forEach((x, i) => { const r = el("div", "qi"), s = el("span", "", x.v), n = el("button", "flat"), d = el("button", "flat"); n.append(icon("up")); d.append(icon("x")); n.title = busy ? "Mandar agora, no meio da tarefa" : "Mandar agora"; d.title = "Tirar da fila"; n.setAttribute("aria-label", n.title); d.setAttribute("aria-label", d.title); n.onclick = () => { queue.splice(i, 1); drawQueue(); if (busy) api.postMessage({ t: "steer", v: x.v }); else { hold = false; ask(x.v, x.job); } }; d.onclick = () => { queue.splice(i, 1); drawQueue(); }; r.append(s, n, d); q.append(r); });
}
function next() { if (busy || hold || !queue.length) return drawQueue(); const x = queue.shift(); drawQueue(); ask(x.v, x.job); }
function send(e, fast) {
  const v = input.value.trim() || (busy ? "" : pics.length ? "Veja a imagem e diga o que há de errado." : atts.length ? "Veja os arquivos anexados e resuma o que há neles." : ""), job = planning ? { t: "plan" } : { t: "send", ctx: withFile };
  if (inCopy && !busy && v) { job.copy = true; inCopy = false; } if (v && (pics.length || atts.length) && !(busy && fast)) { job.imgs = pics; job.files = atts.map((x) => x.path); pics = []; atts = []; drawPics(); }
  if (busy) { if (!v) return e ? api.postMessage({ t: "stop" }) : undefined; input.value = ""; size(); if (fast) return api.postMessage({ t: "steer", v }); queue.push({ v, job }); hold = false; return drawQueue(); }
  if (!v) return input.focus(); hold = false; ask(v, job);
}
function ready() { const t = !!input.value.trim() || (!busy && !!(pics.length || atts.length)); go.classList.toggle("idle", !busy && !t); go.classList.toggle("stop", busy && !t); go.replaceChildren(busy && !t ? el("span", "sq") : icon("up")); go.title = !busy ? "Enviar (Enter)" : t ? "Pôr na fila (Enter) · Mandar agora (Ctrl+Enter)" : "Parar (Esc)"; go.setAttribute("aria-label", !busy ? "Enviar" : t ? "Pôr na fila" : "Parar"); }
function size() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 220) + "px"; ready(); }
// Arquivo aberto: vai junto com o pedido enquanto o rótulo estiver aceso.
let withFile = true, planning = false, inCopy = false, conf = {};
$("chip").onclick = () => { withFile = !withFile; $("chip").setAttribute("aria-pressed", withFile); $("chip").title = withFile ? "Vai junto com o pedido. Clique para não enviar." : "Não vai com o pedido. Clique para enviar."; };
$("chip").prepend(icon("file"));
$("pic").append(icon("image")); $("pic").onclick = () => $("pickpic").click(); $("pickpic").onchange = (e) => { addPics([...e.target.files]); e.target.value = ""; };
$("pickfile").onchange = (e) => { addFiles([...e.target.files]); e.target.value = ""; };
input.addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && !(e.clipboardData.getData("text/plain") && f.every((x) => /^image\//.test(x.type)))) { e.preventDefault(); addFiles(f); } });
// Soltar em qualquer lugar da tela adiciona. Na coluna Arquivos, vai para a raiz do projeto; no resto, para a pasta anexos.
{ let left; const hint = el("div", "dropping"), col = (e) => !!e.target?.closest?.("#right"), off = () => { hint.remove(); document.body.classList.remove("dropin"); }; hint.append(el("span"));
  addEventListener("dragover", (e) => { const t = [...(e.dataTransfer?.types || [])]; if (!t.includes("Files") && !t.some((x) => /uri-list/.test(x))) return; e.preventDefault(); e.dataTransfer.dropEffect = "copy"; hint.firstChild.textContent = col(e) ? "Solte para adicionar na raiz do projeto" : "Solte para adicionar ao projeto e à mensagem"; if (!hint.isConnected) document.body.append(hint); clearTimeout(left); left = setTimeout(off, 400); });
  addEventListener("drop", (e) => { e.preventDefault(); clearTimeout(left); off(); dropped(e, col(e)); }); }
$("at").onclick = () => { input.focus(); const p = input.selectionStart, sp = p && !/\s/.test(input.value[p - 1]) ? " @" : "@"; input.setRangeText(sp, p, input.selectionEnd, "end"); size(); pick = 0; menu(); };
// Microfone: um clique liga, outro transcreve, Esc cancela.
let saying = "", micAt = 0, micTick; const quiet = (b) => { delete b.dataset.on; b.replaceChildren(icon("sound")); b.title = "Ouvir a resposta"; }, mic = $("mic"), micOn = () => mic.dataset.v === "on";
function drawMic(v) { mic.dataset.v = v; clearInterval(micTick); mic.setAttribute("aria-pressed", v === "on"); mic.disabled = v === "work" || v === "wait"; const s = () => { const n = Math.floor((Date.now() - micAt) / 1000); mic.replaceChildren(el("span", "sq"), el("span", "", `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`)); }; if (v === "on") { micAt = Date.now(); s(); micTick = setInterval(s, 1000); } else mic.replaceChildren(icon("mic"), ...(v ? [el("span", "", v === "work" ? "Transcrevendo…" : "Ligando…")] : [])); mic.title = v === "on" ? "Parar e transcrever (Esc cancela)" : "Falar (Ctrl+Alt+Espaço)"; mic.setAttribute("aria-label", mic.title); }
drawMic(""); mic.onclick = () => api.postMessage({ t: "voice" }); addEventListener("keydown", (e) => { if (e.key === "Escape" && micOn()) { e.preventDefault(); e.stopImmediatePropagation(); api.postMessage({ t: "voice", v: "cancel" }); } }, true);
$("more").append(icon("add")); $("more").onclick = () => showMenu($("more"), [{ label: "Adicionar arquivos", icon: "add", hint: "PDF, planilha, certificado…", run: () => $("pickfile").click() }, { label: "Deixar ler outro projeto", icon: "folder", hint: "Só leitura", run: () => api.postMessage({ t: "reach" }) }, { label: "Citar um arquivo", icon: "file", hint: "Ou digite @", run: () => setTimeout(() => $("at").click()) }, { label: "Usar uma skill", icon: "list", hint: "Ou comece com /", run: () => { input.value = "/" + input.value.replace(/^\//, ""); input.setSelectionRange(1, 1); size(); pick = 0; menu(); } }, { label: "Anexar imagem", icon: "image", hint: "Ou cole com Ctrl+V", run: () => $("pic").click() }]);
// Menus de modo e de modelo.
let openMenu = null;
function closeMenu() { if (!openMenu) return; openMenu.remove(); openMenu.from.setAttribute("aria-expanded", "false"); openMenu = null; }
function showMenu(from, items, host) {
  if (openMenu?.from === from) return closeMenu(); closeMenu(); const m = el("div", "menu"); m.setAttribute("role", "menu"); m.from = from; from.setAttribute("aria-expanded", "true");
  for (const i of items) { if (!i) { m.append(el("hr")); continue; } const b = el("button"), t = el("span", "t"); b.setAttribute("role", "menuitemradio"); b.setAttribute("aria-checked", !!i.on); if (i.icon) b.append(icon(i.icon)); t.append(el("span", "", i.label)); if (i.hint) t.append(el("small", "", i.hint)); b.append(t); if (i.on) b.append(icon("check")); b.onclick = () => { closeMenu(); i.run(); input.focus(); }; m.append(b); }
  m.onkeydown = (e) => { const bs = [...m.querySelectorAll("button")], k = bs.indexOf(document.activeElement); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); bs[(k + (e.key === "ArrowDown" ? 1 : bs.length - 1)) % bs.length].focus(); } else if (e.key === "Escape") { closeMenu(); from.focus(); } };
  if (host) m.classList.add("under"); (host || $("box")).append(m); openMenu = m; (m.querySelector('[aria-checked="true"]') || m.querySelector("button")).focus();
}
document.addEventListener("mousedown", (e) => { if (openMenu && !openMenu.contains(e.target) && !openMenu.from.contains(e.target)) closeMenu(); }); addEventListener("blur", closeMenu);
const MODES = { agent: ["Agente", "agent", "Edita e testa sozinho"], review: ["Editar", "file", "Edita direto; comandos perguntam"], ask: ["Perguntar", "hand", "Pede aprovação para cada alteração"], readOnly: ["Só leitura", "eye", "Responde sem mudar nada"], autoEdit: ["Editar sem revisão", "file", ""] };
const set = (k, v) => api.postMessage({ t: "set", k, v }), short = (n) => (n || "").split("/").pop().split(":").slice(0, 2).join(":");
$("mode").onclick = () => showMenu($("mode"), [...["agent", "review", "ask", "readOnly"].map((k) => ({ label: MODES[k][0], icon: MODES[k][1], hint: MODES[k][2], on: !planning && conf.approval === k, run: () => { planning = false; labels(); if (conf.approval !== k) set("approval", k); } })), null, { label: "Plano", icon: "list", hint: "Pesquisa o projeto e propõe antes de mexer", on: planning, run: () => { planning = true; labels(); } }]);
$("which").onclick = () => showMenu($("which"), [["auto", "Automático", conf.cloud ? "Nuvem primeiro; o PC é reserva" : "Escolhe pela dificuldade"], ["fast", "Rápido", short(conf.fast) + ", local"], conf.strong && ["strong", "Forte", short(conf.strong) + ", local e lento"], ["cloud", "Nuvem", conf.cloud ? `${conf.first || conf.cloud} primeiro; as outras são reserva` : "Clique para conectar"]].filter(Boolean).map(([k, label, hint]) => ({ label, hint, on: conf.routing === k, run: () => (conf.routing !== k || k === "cloud") && set("routing", k) })).concat(conf.clouds?.length > 1 ? [null, ...conf.clouds.map((x) => ({ label: x.label, hint: x.hint, on: conf.routing === "cloud" && x.on, run: () => api.postMessage({ t: "lead", v: x.id }) }))] : [], [null, { label: "Mais opções…", hint: "Modelos, chaves e comando de teste", run: () => api.postMessage({ t: "model" }) }]));
function labels() { const m = planning ? ["Plano", "list"] : MODES[conf.approval] || MODES.review; $("mode").replaceChildren(icon(m[1]), el("span", "", m[0]), icon("down")); $("which").replaceChildren(el("span", "", { auto: "Automático", fast: short(conf.fast), strong: short(conf.strong), cloud: conf.first || conf.cloud || "Nuvem" }[conf.routing] || "Automático"), icon("down")); }
go.onclick = (e) => send(e); input.oninput = () => { size(); pick = 0; menu(); };
// Menu do @: lista os arquivos do projeto enquanto você digita.
let files = null, pick = 0, shown = [];
const pop = $("box").insertBefore(el("div", "pop"), $("box").firstChild); pop.hidden = true; pop.setAttribute("role", "listbox");
const at = () => /(?:^|\s)@([\w./-]*)$/.exec(input.value.slice(0, input.selectionStart)), slash = () => /^\/([\p{L}\d_-]*)$/u.exec(input.value.slice(0, input.selectionStart));
let skillList = null;
function row(b, i) { b.setAttribute("role", "option"); b.onmousedown = (e) => { e.preventDefault(); choose(i); }; pop.append(b); }
function menu() {
  const k = slash(); if (k) { if (!skillList) { skillList = []; api.postMessage({ t: "skills" }); return; } const q = k[1].toLowerCase(); shown = skillList.filter((x) => x.name.toLowerCase().startsWith(q)).slice(0, 10); pick = Math.min(pick, Math.max(0, shown.length - 1)); pop.textContent = ""; shown.forEach((x, i) => { const b = el("button", i === pick ? "on" : ""); b.append(el("span", "", "/" + x.name), el("small", "", x.about)); row(b, i); }); pop.hidden = !shown.length; return; } skillList = null;
  const m = at(); if (!m) { pop.hidden = true; files = null; return; } if (!files) { files = []; api.postMessage({ t: "files" }); return; }
  const q = m[1].toLowerCase(), score = (f) => { const l = f.toLowerCase(), b = l.split("/").pop(); return b.startsWith(q) ? 0 : b.includes(q) ? 1 : l.includes(q) ? 2 : 9; };
  shown = files.map((f) => [score(f), f]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].length - b[1].length).slice(0, 8).map((x) => x[1]); pick = Math.min(pick, Math.max(0, shown.length - 1));
  pop.textContent = ""; shown.forEach((f, i) => { const b = el("button", i === pick ? "on" : "", ""); const cutAt = f.lastIndexOf("/") + 1; b.append(icon("file"), el("span", "", f.slice(cutAt)), el("small", "", f.slice(0, cutAt))); b.setAttribute("role", "option"); b.onmousedown = (e) => { e.preventDefault(); choose(i); }; pop.append(b); }); pop.hidden = !shown.length;
}
function choose(i) { const k = slash(); if (k && shown[i]?.name) { input.setRangeText("/" + shown[i].name + " ", 0, input.selectionStart, "end"); pop.hidden = true; skillList = null; pick = 0; size(); return input.focus(); } const p = input.selectionStart, m = at(); if (!m || !shown[i]) return; input.setRangeText(shown[i] + " ", p - m[1].length, p, "end"); pop.hidden = true; files = null; pick = 0; input.focus(); }
input.onblur = () => (pop.hidden = true);
input.onkeydown = (e) => { if (!pop.hidden && shown.length) { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); pick = (pick + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length; return menu(); } if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); return choose(pick); } if (e.key === "Escape") { pop.hidden = true; return; } } if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && busy) { e.preventDefault(); return send(null, true); } if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } else if (e.key === "Escape" && busy) api.postMessage({ t: "stop" }); };
// Um passo do agente: uma linha discreta que abre para mostrar a saída.
function step(cls, verb, what) { const d = el("details", "step " + cls), s = el("summary"); s.append(el("span", "verb", verb)); if (what) s.append(el("span", "what", what)); s.append(icon("right")); d.append(s); return d; }
const LOOK = /^\s*(?:ls|dir|cat|type|find|grep|rg|head|tail|wc|pwd|tree|git (?:status|log|diff|show))\b/;
// Passos seguidos viram uma linha só: "Explorou 3 arquivos, 1 busca, rodou 2 comandos".
const JOIN = ["look", "bash", "terminal", "search", "page", "explore"], joins = (x) => x?.classList.contains("step") && JOIN.some((k) => x.classList.contains(k));
// Uma alteração fica aberta só enquanto é a última. Quando vem outra ação, ela entra no resumo.
function fold() {
  const kids = turn ? [...turn.children] : [], mid = []; let last = kids.pop(); while (last?.classList.contains("think")) { mid.unshift(last); last = kids.pop(); } if (!last?.classList.contains("edit")) return;
  const before = []; let prev = kids.pop(); while (prev?.classList.contains("think")) { before.unshift(prev); prev = kids.pop(); } let g = prev?.classList.contains("group") ? prev : null;
  if (!g) { g = step("group", "", " "); g.append(el("div", "body")); if (joins(prev)) { prev.replaceWith(g); g.lastChild.append(prev, ...before); } else last.before(g); } else g.lastChild.append(...before);
  g.lastChild.append(last, ...mid); regroup(g);
}
function explore(d) {
  const kids = turn ? [...turn.children] : [], thoughts = []; let last = kids.pop(); while (last?.classList.contains("think")) { thoughts.unshift(last); last = kids.pop(); }
  if (last?.classList.contains("group")) last.lastChild.append(...thoughts, d);
  else if (joins(last)) { const g = step("group", "", " "), body = el("div", "body"); last.replaceWith(g); body.append(last, ...thoughts, d); g.append(body); last = g; }
  else return add(d);
  regroup(last); if (near()) down(); return d;
}
function regroup(g) {
  if (!g) return; const all = (q) => [...g.querySelectorAll(q)], of = (x, a, b) => `${x} ${x === 1 ? a : b}`, names = (l, q) => new Set(l.map((x) => x.querySelector(q)?.textContent)).size, sum = (q) => all(q).reduce((n, x) => n + Number(x.textContent.replace(/\D/g, "")), 0);
  const ed = all(".edit:not(.bad)"), n = all(".look.read").length, k = all(".look:not(.read), .step.search").length, r = all(".bash:not(.look)").length, t = all(".step.terminal, .step.page").length, bad = all(".bad").length, see = [n && of(n, "arquivo", "arquivos"), k && of(k, "busca", "buscas")].filter(Boolean).join(", ");
  const l = [ed.length && ["editou", of(names(ed, ".fname"), "arquivo", "arquivos")], see && ["explorou", see], r && ["rodou", of(r, "comando", "comandos")], t && ["testou", of(t, "vez", "vezes")], bad && ["", of(bad, "falhou", "falharam")]].filter(Boolean); if (!l.length) l.push(["trabalhou", ""]);
  const [v, w] = l.shift(), s = g.querySelector("summary"); s.querySelector(".verb").textContent = v ? v[0].toUpperCase() + v.slice(1) : ""; s.querySelector(".what").textContent = [w, ...l.map((x) => x.join(" ").trim())].filter(Boolean).join(", "); s.querySelector(":scope > .n")?.remove(); const a = sum(".edit .head .n .a"), d = sum(".edit .head .n .d"); if (a || d) s.lastElementChild.before(counts(a, d));
}
let think = null;
function thoughtEnd() { if (!think) return; const s = Math.round((now() - think.at) / 1000), { d, text } = think; think = null; if (s < 2 && text.length < 240) return d.remove(); d.classList.remove("live"); d.querySelector(".verb").textContent = `Pensou por ${Math.max(1, s)} s`; if (text) { const b = el("div", "body ai"); render(b, text); d.append(b); } else d.classList.add("flat"); }
function diffView(p, more) { const w = el("pre", "diff"); p.lines.forEach((l) => w.append(el("span", l[0] === "+" ? "a" : l[0] === "-" ? "d" : "", (l.slice(1) || " ") + "\n"))); if (p.more) w.append(el("span", "", `… mais ${p.more} linhas`)); return w; }
const counts = (a, d) => { const s = el("span", "n"); if (a) s.append(el("span", "a", "+" + a)); if (d) s.append(el("span", "d", "−" + d)); return s; };
function fileHead(name) { const i = name.lastIndexOf("/") + 1, h = el("span", "fname"); h.append(icon("file"), el("span", "", name.slice(i))); if (i) h.append(el("small", "", name.slice(0, i))); return h; }
const on = {
  busy: (m) => { if (m.v !== busy) setBusy(m.v); if (!m.v) { if (m.stopped || m.failed) hold = queue.length > 0; next(); } },
  user: (m) => openTurn(m.v, m.turn, m.small), steer: (m) => { cur = null; add(el("div", "me mid", m.v)); }, queued: (m) => { queue[m.first ? "unshift" : "push"]({ v: m.v, job: { t: "send", ctx: withFile } }); drawQueue(); if (!busy) next(); },
  point: (m) => { const t = [...log.querySelectorAll(".turn")].find((x) => x.dataset.turn === m.turn), me = t?.querySelector(".me"); if (!me || me.querySelector(".back")) return; const b = el("button", "back"); b.append(icon("back")); b.title = "Voltar os arquivos para antes deste pedido"; b.setAttribute("aria-label", b.title); b.onclick = (e) => { e.stopPropagation(); if (!busy) api.postMessage({ t: "rollback", turn: m.turn }); }; me.append(b); },
  usage: (m) => { const top = Math.max(...m.rows.map((r) => r.i + r.o)), sum = m.rows.reduce((n, r) => n + r.i + r.o, 0), d = step("use", secs(m.ms), `${num(sum)} tokens · ${m.rows.map((r) => r.name).join(", ")}`), b = el("div", "body"); for (const r of m.rows) { const l = el("div", "ur"), h = el("div", "uh"), t = el("div", "track"), f = el("div", "fill"); h.append(el("span", "", r.name), el("span", "", `${num(r.i + r.o)} tokens · ${r.n} ${r.n === 1 ? "pedido" : "pedidos"} · ${secs(r.ms)}`)); f.style.width = Math.max(1, ((r.i + r.o) / top) * 100) + "%"; t.append(f); l.append(h, t); b.append(l); } const a = el("button", "link", "Ver o uso completo"); a.onclick = () => api.postMessage({ t: "openUsage" }); b.append(a); d.append(b); add(d); },
  restored: () => { pending = []; review(); },
  terms: (m) => { const b = $("terms"), on = m.v.filter((x) => x.on); b.hidden = !on.length; b.textContent = ""; for (const x of on) { const r = el("div", "qi"), s = el("button", "flat name"), d = el("button", "flat"); s.append(icon("term"), el("span", "", x.command), el("small", "", x.url.replace("http://", ""))); s.title = "Mostrar o terminal"; s.onclick = () => api.postMessage({ t: "term", act: "show", id: x.id }); d.append(el("span", "sq")); d.title = "Parar"; d.setAttribute("aria-label", "Parar " + x.command); d.onclick = () => api.postMessage({ t: "term", act: "stop", id: x.id }); r.append(s, d); b.append(r); } },
  replay: (m) => { on.clear({ quiet: true }); for (const e of m.v) { clock = e.at || 0; try { on[e.t]?.(e); } catch {} } clock = 0; thoughtEnd(); cur = null; document.querySelectorAll(".live").forEach((x) => { x.classList.remove("live"); const s = x.querySelector(".st"); if (s) s.textContent = "interrompida"; }); (m.points || []).forEach((turn) => on.point({ turn })); setBusy(!!m.busy); down(); },
  delta: (m) => { thoughtEnd(); if (!cur) { cur = add(el("div", "ai")); raw = ""; } state("Escrevendo…"); raw += m.v; stick(() => render(cur, raw)); },
  thinking: () => { cur = null; if (!think) { const d = step("think live", "Pensando", ""); think = { d: add(d), at: now(), text: "" }; } state(""); }, thought: (m) => { if (!think) on.thinking(); think.text += m.v; },
  preparing: () => { thoughtEnd(); cur = null; state("Preparando uma ação…"); },
  endmsg: (m) => { thoughtEnd(); if (cur && /^\s*Revisado\.?\s*$/.test(raw)) { const d = step("good flat", "Revisou a alteração", ""); d.firstChild.prepend(icon("check")); cur.replaceWith(d); } else if (cur && raw.length > 40) { const v = raw, b = el("button", "flat cp"); b.append(icon("copy")); b.title = "Copiar a resposta"; b.setAttribute("aria-label", b.title); b.onclick = () => { api.postMessage({ t: "copy", v }); b.replaceChildren(icon("check")); setTimeout(() => b.replaceChildren(icon("copy")), 1500); }; const w = el("span", "cps"), h = el("button", "flat cp"); h.append(icon("sound")); h.title = "Ouvir a resposta"; h.setAttribute("aria-label", h.title); h.onclick = () => { const off = h.dataset.on; document.querySelectorAll(".cp[data-on]").forEach(quiet); if (!off) { h.dataset.on = saying = String(Date.now()); h.replaceChildren(el("span", "sq")); h.title = "Parar de ouvir"; } api.postMessage({ t: "say", v, id: h.dataset.on, off: !!off }); }; w.append(h, b); cur.append(w); } cur = null; if (m.used && (m.max || ctxMax)) ring(Math.min(100, Math.round((m.used / (m.max || ctxMax)) * 100))); if (m.error) on.fail({ v: m.error, keep: true }); else if (busy) state("Lendo o resultado…"); },
  tool: (m) => {
    thoughtEnd(); if (m.name === "plan_step") return; fold(); let d; const live = { read: "Lendo", bash: "Rodando", terminal: "Usando o terminal", explore: "Explorando", search: "Buscando no projeto", ask_user: "Perguntando", submit_plan: "Montando o plano", plan_step: "Marcando", page: "Testando a página", mcp: "Usando " + m.label, edit: "Editando", write: "Escrevendo" }[m.name] || "Usando " + m.name;
    if (m.name === "edit" || m.name === "write") { d = el("section", "edit live"); const h = el("button", "head"); h.append(fileHead(m.args), el("span", "st", live + "…")); h.title = "Abrir arquivo"; h.onclick = () => api.postMessage({ t: "open", id: m.id }); d.append(h); add(d); }
    else { const look = m.name === "read" || (m.name === "bash" && LOOK.test(m.args)); d = step((look ? "look " : "") + m.name + " live", live, m.args.replace(/\s+/g, " ")); d.append(el("pre", "out")); look || JOIN.includes(m.name) ? explore(d) : add(d); }
    d.tool = m.name; d.label = m.label; tools.set(m.id, d); state(live + "…");
  },
  tooldone: (m) => {
    const d = tools.get(m.id); if (!d) return; d.classList.remove("live"); if (m.error) d.classList.add("bad");
    if (d.classList.contains("edit")) {
      const st = d.querySelector(".st"); if (m.error) { st.textContent = "não aplicada"; const x = step("", "Ver motivo", ""); x.append(el("pre", "out", m.out)); d.append(x); regroup(d.parentElement?.closest(".group")); return; }
      if (!m.diff || !m.diff.lines.length) { st.textContent = "sem mudança"; return; }
      st.replaceWith(counts(m.diff.add, m.diff.del)); regroup(d.parentElement?.closest(".group")); const v = diffView(m.diff); d.append(v);
      if (m.diff.lines.length > 9) { v.classList.add("short"); const b = el("button", "more"); b.append(icon("down")); b.title = "Mostrar tudo"; b.setAttribute("aria-label", "Mostrar a alteração inteira"); b.onclick = () => { const s = v.classList.toggle("short"); b.classList.toggle("up", !s); }; d.append(b); } if (busy) down(); return;
    }
    d.querySelector(".verb").textContent = (m.error ? { read: "Não leu", bash: "Falhou", terminal: "Terminal falhou", page: "Página falhou" } : { terminal: "Usou o terminal", explore: "Explorou com ajudantes", search: "Buscou no projeto", ask_user: "Perguntou", submit_plan: "Montou o plano", plan_step: "Marcou", page: "Testou a página", read: "Leu", bash: LOOK.test(d.querySelector(".what").textContent) ? "Buscou" : "Rodou" })[d.tool] || (d.label ? "Usou " + d.label : "Usou"); d.querySelector(".out").textContent = m.out || "(sem saída)"; regroup(d.parentElement?.closest(".group"));
  },
  shot: (m) => { if (!/^f\w+\.jpg$/.test(m.v)) return; const b = el("button", "shot"), i = el("img"); i.alt = `Foto da página: ${m.title || ""}`; i.src = `${document.body.dataset.fotos}/${m.v}`; i.onerror = () => b.remove(); i.onload = () => { if (busy) down(); }; b.title = "Abrir a foto"; b.onclick = () => api.postMessage({ t: "openShot", v: m.v }); b.append(i); add(b); },
  approve: (m) => {
    thoughtEnd(); state("Esperando sua aprovação"); const c = el("section", "approve"), title = { write: m.isNew ? "Criar arquivo" : "Sobrescrever arquivo", edit: "Editar arquivo", command: m.page ? "Usar a página de teste" : m.http ? "Enviar ao servidor local" : m.live ? "Abrir no terminal" : "Rodar comando", read: "Ler arquivo fora do projeto", folder: m.folders?.length > 1 ? "Deixar o agente ler estes projetos?" : "Deixar o agente ler este projeto?", tool: "Usar ferramenta", mcp: `Usar ${m.title}` }[m.kind] || m.kind;
    c.append(el("h2", "", title)); if (m.path) c.append(el("code", "path", m.path)); if (m.command || m.detail) c.append(el("pre", "cmd", m.command || m.detail));
    if (m.preview) c.append(diffView(m.preview)); if (m.warn) c.append(el("div", "note bad", m.warn)); else if (m.why) c.append(el("div", "note", `Pergunto porque: ${m.why}.`.replace("..", "."))); if (m.folders) { for (const x of m.folders) c.append(el("code", "path", x)); c.append(el("div", "note", "Só leitura: ele não altera nada lá. O que ele ler vai junto com o pedido para a IA. O .env, as chaves e o .venomignore de lá continuam protegidos.")); }
    const a = el("div", "acts"), y = el("button", "yes", m.kind === "command" ? "Rodar" : m.folders ? "Permitir" : "Aprovar"), n = el("button", "no", "Recusar"); const done = (ok, always) => { api.postMessage({ t: "answer", id: m.id, ok, always }); c.replaceWith(...(m.folders && ok ? [el("div", "note", `${always ? "Leitura sempre liberada neste projeto" : "Leitura liberada"}: ${m.folders.join(", ")}`)] : always ? [el("div", "note", m.kind === "mcp" ? always === "reads" ? `As consultas do ${m.title} não perguntam mais neste projeto.` : "Ferramenta sempre permitida neste projeto." : m.http ? "Envios ao servidor local liberados nesta conversa." : always === "kind" ? `Não pergunto mais por ${m.kinds.join(" e ")} neste projeto.` : "Comando sempre permitido neste projeto.")] : ok ? [] : [el("div", "note", "Você recusou.")])); state("Continuando…"); }; y.onclick = () => done(true); n.onclick = () => done(false); a.append(y, n); if (m.kinds) { const s = el("button", "link", "Sempre "); s.append(el("code", "", m.kinds.join(" e "))); s.title = "Vale para este tipo de comando, neste projeto"; s.onclick = () => done(true, "kind"); a.append(s); } else if (m.always) { const s = el("button", "link", m.kind === "mcp" ? "Sempre esta ferramenta" : m.folders ? "Sempre, neste projeto" : m.http ? "Liberar nesta conversa" : "Sempre este comando"); s.onclick = () => done(true, true); a.append(s); } if (m.reads) { const s = el("button", "link", `Sempre as consultas do ${m.title}`); s.title = "Vale para as ferramentas que o serviço marca como só de leitura"; s.onclick = () => done(true, "reads"); a.append(s); }
    if (m.preview) { const d = el("button", "link", "Ver no editor"); d.onclick = () => api.postMessage({ t: "diff", id: m.id }); a.append(d); } c.append(a); add(c); log.scrollTop = log.scrollHeight;
  },
  mic: (m) => drawMic(m.v), said: () => document.querySelectorAll(".cp[data-on]").forEach(quiet),
  heard: (m) => { const p = input.selectionStart ?? input.value.length, sp = p && !/\s$/.test(input.value.slice(0, p)) ? " " : ""; input.setRangeText(sp + m.v, p, input.selectionEnd ?? p, "end"); input.focus(); size(); },
  status: (m) => state(m.v),
  // Perguntas do agente: escolhe uma opção ou escreve outra.
  questions: (m) => {
    thoughtEnd(); state("Esperando sua resposta"); const c = el("section", "approve ask"), got = m.v.map(() => "");
    m.v.forEach((q, i) => { const g = el("div", "q"); g.setAttribute("role", "group"); g.setAttribute("aria-label", q.q); g.append(el("h2", "", q.q)); const o = el("input"); o.placeholder = "Outra resposta"; o.setAttribute("aria-label", "Outra resposta para: " + q.q); const bs = q.options.map((x) => { const b = el("button", "opt", x); b.setAttribute("aria-pressed", "false"); b.onclick = () => { got[i] = x; o.value = ""; bs.forEach((y) => y.setAttribute("aria-pressed", String(y === b))); }; g.append(b); return b; }); o.oninput = () => { got[i] = o.value.trim(); bs.forEach((y) => y.setAttribute("aria-pressed", "false")); }; g.append(o); c.append(g); });
    const a = el("div", "acts"), y = el("button", "yes", "Responder"), n = el("button", "no", "Decida você"); const done = (v) => { c.remove(); state("Continuando…"); api.postMessage({ t: "questions", id: m.id, v }); }; y.onclick = () => done(got); n.onclick = () => done(m.v.map(() => "")); a.append(n, y); c.append(a); add(c); down();
  },
  answered: (m) => { for (const x of m.v) { const d = el("div", "note"); d.append(x.q + " ", el("strong", "", x.a)); add(d); } },
  planned: (m) => { sealPlans("Aprovado"); const c = el("section", "todo"); c.append(el("h2", "", m.title)); m.steps.forEach((s) => { const r = el("div", "ti"); r.append(el("span", "dot"), el("span", "", s)); c.append(r); }); add(c); todo = c; },
  planstep: (m) => { const r = todo?.querySelectorAll(".ti")[m.n - 1]; if (!r) return; r.className = "ti " + m.v; if (m.v === "done") r.firstChild.replaceChildren(icon("check")); r.setAttribute("aria-label", (m.v === "done" ? "Feita: " : "Em andamento: ") + r.lastChild.textContent); },
  plan: (m) => {
    if (m.deep) {
      sealPlans("Substituído"); const c = el("section", "approve plan"), ol = el("ol"); c.append(el("h2", "", m.title)); if (m.summary) c.append(el("p", "", m.summary));
      m.steps.forEach((s, i) => { const li = el("li"), t = el("textarea"), x = el("button", "link", "Tirar"); t.value = s; t.setAttribute("aria-label", `Etapa ${i + 1}`); const fit = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }; t.oninput = fit; setTimeout(fit); const f = el("div", "sf"); for (const n of m.files?.[i] || []) f.append(el("code", "", n)); f.append(x); x.onclick = () => li.remove(); li.append(t, f); ol.append(li); }); c.append(ol);
      for (const [k, v] of [["Como vou conferir", m.check], ["Atenção", m.risks]]) if (v) { const p = el("p", "mut"); p.append(el("strong", "", k + ": "), v); c.append(p); }
      const adj = el("textarea"), a = el("div", "acts"), y = el("button", "yes", "Executar plano"), r = el("button", "no", "Ajustar"), n = el("button", "flat", "Descartar"); adj.placeholder = "O que mudar no plano? (opcional)"; adj.rows = 1; adj.setAttribute("aria-label", "O que mudar no plano");
      const steps = () => [...ol.querySelectorAll("textarea")].map((t) => t.value.trim()).filter(Boolean), lock = (t) => { finish(c, t); adj.remove(); c.querySelectorAll("textarea").forEach((x) => (x.readOnly = true)); c.querySelectorAll(".sf .link").forEach((x) => x.remove()); };
      y.onclick = () => { const s = steps(); if (busy || !s.length) return; planning = false; labels(); lock("Aprovado"); setBusy(true); api.postMessage({ t: "runplan", goal: m.goal, title: m.title, steps: s }); };
      r.onclick = () => { if (busy) return; const v = adj.value.trim(); if (!v) return adj.focus(); lock("Ajuste pedido"); setBusy(true); api.postMessage({ t: "replan", goal: m.goal, v }); };
      n.onclick = () => lock("Descartado"); c.seal = lock; a.append(n, r, y); c.append(adj, a); add(c); c.scrollIntoView({ block: "nearest" }); return;
    }
    const c = el("section", "approve plan"); c.append(el("h2", "", m.again ? "Continuar daqui?" : "Etapas propostas"), el("div", "note", "Edite ou apague o que não estiver bom. Cada etapa começa com uma conversa limpa."));
    const ol = el("ol"); m.steps.forEach((s) => { const li = el("li"), t = el("textarea"), x = el("button", "link", "Apagar"); t.value = s; t.rows = 3; t.setAttribute("aria-label", "Etapa"); x.onclick = () => li.remove(); li.append(t, x); ol.append(li); });
    const a = el("div", "acts"), y = el("button", "yes", m.again ? "Tentar de novo" : "Executar etapas"), n = el("button", "no", "Cancelar");
    y.onclick = () => { const steps = [...ol.querySelectorAll("textarea")].map((t) => t.value.trim()).filter(Boolean); if (busy || !steps.length) return; finish(c, `${steps.length} etapas`); ol.querySelectorAll("textarea").forEach((t) => (t.readOnly = true)); ol.querySelectorAll("button").forEach((b) => b.remove()); setBusy(true); api.postMessage({ t: "steps", goal: m.goal, steps }); };
    n.onclick = () => finish(c, "Cancelado"); a.append(y, n); c.append(ol, a); add(c); log.scrollTop = log.scrollHeight;
  },
  retry: (m) => { document.querySelectorAll(".retry").forEach((x) => x.remove()); const d = el("div", "note retry"); for (const [k, t] of [["more", "Continuar de onde parou"], ["cloud", "Refazer na nuvem"], ["strong", "Refazer com o modelo forte"]]) if (m[k]) { const b = el("button", "link", t); b.onclick = () => { if (busy) return; d.remove(); setBusy(true); api.postMessage({ t: "send", v: m.v,  ctx: withFile, force: k === "more" ? "cloud" : k, more: k === "more" }); }; d.append(b); } if (d.children.length) add(d); },
  cloud: (m) => {
    state("Esperando sua resposta"); const c = el("section", "approve"), a = el("div", "acts"); const to = m.to.length > 1 ? `${m.to.slice(0, -1).join(", ")} e ${m.to.at(-1)}` : m.to[0], g = m.to.length === 1 && to === "Google"; c.append(el("h2", "", `Enviar para ${g ? "o Google" : m.to.length > 1 ? "a nuvem" : to}?`), el("div", "note", `O pedido e os arquivos que o agente ler em "${m.project}" podem ir para ${g ? "o Google" : to}. ${g ? "No plano grátis, eles podem ser usados para melhorar os produtos do Google." : m.to.length > 1 ? "Em planos grátis, essas empresas podem guardar ou aproveitar esses dados." : "As regras de uso dos dados são as dessa empresa."}`));
    const done = (v, t) => { c.replaceWith(el("div", "note", t + ".")); state("Continuando…"); api.postMessage({ t: "cloud", id: m.id, v }); };
    for (const [v, k, t, r] of [["yes", "yes", "Enviar", "Você permitiu o envio"], ["no", "no", "Usar modelo local", "Ficou no modelo local"], ["always", "link", "Sempre neste projeto", "Envio sempre permitido neste projeto"]]) { const b = el("button", k, t); b.onclick = () => done(v, r); a.append(b); }
    c.append(a); add(c); log.scrollTop = log.scrollHeight;
  },
  test: (m) => { const d = step("test " + (m.ok ? "good" : "bad"), !m.ok ? "Testes falharam" : /--check|php -l|\blint\b|tsc/.test(m.cmd) ? "Sintaxe conferida" : "Testes passaram", m.cmd); d.firstChild.prepend(icon(m.ok ? "check" : "x")); d.append(el("pre", "out", m.out || "(sem saída)")); d.open = !m.ok; add(d); },
  files: (m) => { files = m.v; menu(); }, attached: (m) => { if (!m.root) { for (const x of m.ok) if (!atts.some((y) => y.path === x.path)) atts.push(x); drawPics(); input.focus(); } for (const v of m.bad) toast(v, true); if (m.root && m.ok.length) toast(`Adicionado ao projeto: ${m.ok.map((x) => x.name).join(", ")}`); }, skills: (m) => { skillList = m.v; menu(); },
  changed: (m) => { pending.push(m); review(); },
  undone: (m) => { if (m.error) return void add(el("div", "note bad", m.error)); pending = pending.filter((x) => x.id !== m.id); review(); add(el("div", "note", "Alteração desfeita.")); },
  note: (m) => add(el("div", "note" + (m.bad ? " bad" : ""), m.v)),
  fail: (m) => { add(el("div", "note bad", m.v)); if (!m.keep) setBusy(false); },
  ended: (m) => { if (busy) on.fail({ v: m.error }); },
  cfg: (m) => { conf = m; labels(); },
  model: (m) => { ctxMax = m.ctx; $("which").title = "Em uso: " + m.name; },
  file: (m) => { $("file").textContent = m.v; $("chip").hidden = !m.v; }, focus: () => input.focus(),
  commitForm: (m) => commitForm(m.v, m.id), commitMsg: (m) => { const t = form?.id === m.id && form.text; if (t && !form.touched) { t.value = m.v; form.fit(); } if (form?.id === m.id && form.hint) form.hint.textContent = ""; },
  commitDone: (m) => commitDone(m.v), commitGone: (m) => { closeForm(); if (agentsRight()) { const n = el("div", "cok", m.v); $("cform").replaceChildren(n); setTimeout(() => n.remove(), 4000); } }, bringForm: (m) => bringForm(m.v),
  commitError: (m) => { if (!form) openForm(); form.box.querySelector(".cerr")?.remove(); form.box.append(el("div", "cerr note bad", m.v)); form.box.inert = false; form.ready?.(); if (!form.text && !form.box.querySelector("button")) { const b = el("button", "flat", "Fechar"); b.onclick = closeForm; form.box.append(b); } },
  clear: (m) => { closeForm(); [...log.children].forEach((x) => x !== $("state") && x.remove()); tools.clear(); turn = null; think = null; cur = null; pending = []; review(); queue = []; hold = false; drawQueue(); setBusy(false); $("ring").hidden = true; if (!m.quiet) { add(el("div", "note", "Conversa nova.")); input.focus(); } },
};
const num = (n) => (n >= 1e6 ? (n / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mi" : n >= 1e4 ? Math.round(n / 1e3) + " mil" : n.toLocaleString("pt-BR")), secs = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
function ring(p) { const r = $("ring"); r.hidden = false; r.title = `Memória da conversa: ${p}% cheia. Clique para ver o uso dos modelos.`; r.onclick = () => api.postMessage({ t: "openUsage" }); r.textContent = p + "%"; }
// Barra de revisão: junta tudo que ainda não foi mantido nem desfeito.
let pending = [];
function review() {
  const r = $("review"), files = new Map(); for (const c of pending) for (const f of c.files) { const x = files.get(f.file) || { ...f, add: 0, del: 0 }; x.add += f.add; x.del += f.del; x.id ??= c.id; files.set(f.file, x); }
  const stay = near(); r.hidden = !files.size; if (!files.size) return r.replaceChildren(); const all = [...files.values()], open = r.querySelector("details")?.open;
  const d = el("details"), s = el("summary"), sum = (k) => all.reduce((n, f) => n + f[k], 0); d.open = !!open; s.append(icon("right"), el("span", "", `${all.length} ${all.length === 1 ? "arquivo" : "arquivos"}`), counts(sum("add"), sum("del")));
  for (const f of all) { const b = el("button", "row"); b.append(fileHead(f.name.replace(/\\/g, "/")), counts(f.add, f.del)); b.title = "Ver antes e depois"; b.onclick = () => api.postMessage({ t: "real", id: f.id, v: f.file }); d.append(b); } d.prepend(s);
  const a = el("div", "acts"), u = el("button", "flat", "Desfazer"), k = el("button", "yes", "Manter"); u.onclick = () => { if (busy) return; [...pending].reverse().forEach((c) => api.postMessage({ t: "undo", id: c.id })); }; k.onclick = () => { api.postMessage({ t: "kept" }); pending = []; review(); const n = el("div", "note", "Alterações mantidas. "), g = el("button", "link", "Fazer commit"); g.onclick = () => api.postMessage({ t: "commit" }); n.append(g); add(n); }; a.append(u, k); r.replaceChildren(d, a); if (stay) down();
}
// Commit na própria tela: na coluna da direita dos agentes ou em cima da caixa de mensagem no painel comum.
let form = null;
const agentsRight = () => $("cform") && getComputedStyle($("right")).display !== "none";
function closeForm() { if (!form) return; form.box.remove(); form = null; $("commit").hidden = true; document.body.classList.remove("commiting"); }
function openForm(title) { closeForm(); const box = el("section", "cbox"), side = agentsRight(), at = side ? $("cform") : $("commit"); at.replaceChildren(box); if (side) document.body.classList.add("commiting"); else $("commit").hidden = false; if (title) box.append(el("h2", "", title)); form = { box }; return box; }
const btn = (c, t, f) => { const b = el("button", c, t); b.onclick = f; return b; };
function commitForm(v, id) {
  const box = openForm(v.none ? "Guardar versões deste projeto" : `Commit em ${v.branch || "sem branch"}`); form.id = id; const acts = el("div", "acts");
  if (v.none) { box.append(el("p", "mut", `Cria um repositório Git na pasta do projeto${v.ignore ? " e um .gitignore que deixa de fora node_modules, .env e arquivos de log" : ""}. Fica só no seu computador.`)); acts.append(btn("yes", "Começar", () => { box.inert = true; api.postMessage({ t: "commitInit" }); }), btn("flat", "Cancelar", closeForm)); return box.append(acts); }
  if (v.conflict || !v.files.length) { box.append(el("p", "mut", v.conflict ? "Há arquivos em conflito. Resolva antes do commit." : v.hidden.length ? "Só sobraram arquivos com senhas ou chaves, e esses o Venom não coloca no Git." : "Nada para salvar: tudo já está no Git.")); acts.append(btn("flat", "Fechar", closeForm)); return box.append(acts); }
  const text = el("textarea"); text.rows = 2; text.value = v.msg; text.setAttribute("aria-label", "Mensagem do commit"); form.text = text; form.fit = () => { text.style.height = "auto"; text.style.height = Math.min(text.scrollHeight + 2, 160) + "px"; }; const hint = (form.hint = el("small", "mut", "Escrevendo uma mensagem melhor…"));
  const list = el("div", "clist"), all = el("input"), top = el("label", "cfile all"), num = el("span"), checks = []; all.type = "checkbox";
  for (const f of v.files) { const l = el("label", "cfile"), i = el("input"), k = f.file.lastIndexOf("/") + 1; i.type = "checkbox"; i.checked = !f.warn; i.value = f.file; l.append(i, el("span", "", f.file.slice(k)), el("small", "", f.warn || f.file.slice(0, k)), counts(f.add, f.del)); l.title = `${f.file} (${f.state})${f.warn ? `: ${f.warn}. O que entra no Git fica no histórico mesmo depois de apagado.` : ""}`; if (f.warn) l.classList.add("warn"); checks.push(i); list.append(l); }
  const who = {}; if (!v.name || !v.email) { const w = el("div", "cwho"); w.append(el("small", "mut", "O Git pede seu nome e e-mail, só na primeira vez.")); for (const [k, ph] of [["name", "Seu nome"], ["email", "Seu e-mail"]]) { const i = (who[k] = el("input")); i.placeholder = ph; i.value = v[k] || ""; i.setAttribute("aria-label", ph); w.append(i); } form.who = w; }
  const go = btn("yes", "", () => { if (go.disabled) return; form.touched = true; box.querySelector(".cerr")?.remove(); box.inert = true; go.textContent = "Fazendo o commit…"; api.postMessage({ t: "commitGo", msg: text.value, files: checks.filter((c) => c.checked).map((c) => c.value), name: who.name?.value, email: who.email?.value }); }), count = () => { const n = checks.filter((c) => c.checked).length; num.textContent = `${n} de ${checks.length} ${checks.length === 1 ? "arquivo" : "arquivos"}`; all.checked = n === checks.length; all.indeterminate = n > 0 && n < checks.length; go.disabled = !n || !text.value.trim(); go.textContent = "Fazer commit"; };
  form.ready = count; all.onchange = () => { checks.forEach((c) => (c.checked = all.checked)); count(); }; list.onchange = count; text.oninput = () => { form.touched = true; hint.textContent = ""; form.fit(); count(); }; text.onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go.click(); } else if (e.key === "Escape") closeForm(); }; go.title = "Ctrl+Enter";
  top.append(all, num); acts.append(go, btn("flat", "Cancelar", closeForm)); box.append(text, hint, top, list); if (form.who) box.append(form.who); const notes = [v.hidden.length && `Fora por segurança: ${v.hidden.slice(0, 3).join(", ")}`, v.dirty && `${v.dirty === 1 ? "Um arquivo aberto será salvo" : v.dirty + " arquivos abertos serão salvos"} antes`].filter(Boolean); if (notes.length) box.append(el("small", "mut", notes.join(". ") + ".")); box.append(acts); count(); form.fit(); text.focus(); text.select();
}
function commitDone(v) {
  const box = openForm(), h = el("div", "cok"), acts = el("div", "acts"), r = v.remote; h.append(icon("check"), el("span", "", v.msg), el("code", "", v.hash.slice(0, 7))); box.append(h);
  if (r) acts.append(btn("no", "Enviar", () => { acts.replaceChildren(btn("yes", "Confirmar envio", () => { box.inert = true; api.postMessage({ t: "commitPush", to: r.url }); }), btn("flat", "Agora não", closeForm)); box.insertBefore(el("p", "mut", `Vai para ${r.url}, branch ${r.to}${r.fresh ? " (nova no servidor)" : ""}, com tudo o que ainda não foi enviado.`), acts); }));
  acts.append(btn("flat", "Desfazer", () => { box.inert = true; api.postMessage({ t: "commitUndo", hash: v.hash }); }), btn("flat", "Fechar", closeForm)); box.append(acts);
}
function bringForm(v) { const box = openForm(`Trazer para ${v.to}`), acts = el("div", "acts"); if (!v.list.length) box.append(el("p", "mut", "Esta cópia não tem nada novo para trazer.")); else { const u = el("ul"); v.list.slice(0, 10).forEach((x) => u.append(el("li", "", x))); if (v.list.length > 10) u.append(el("li", "", `e mais ${v.list.length - 10}`)); box.append(u, el("small", "mut", "Se houver conflito, nada muda e eu aviso.")); acts.append(btn("yes", "Trazer", () => { box.inert = true; api.postMessage({ t: "bringGo" }); })); } acts.append(btn("flat", v.list.length ? "Cancelar" : "Fechar", closeForm)); box.append(acts); }
// Ao reabrir uma conversa, só o último plano ainda não executado continua com os botões.
function sealPlans(t) { if (clock) document.querySelectorAll(".plan:not(.done)").forEach((x) => x.seal?.(t)); }
setBusy(false); labels(); size();
addEventListener("message", (e) => on[e.data.t]?.(e.data)); api.postMessage({ t: "ready" });
