"use strict";
// Tela de agentes: uma janela só. Projetos e conversas à esquerda, a conversa no centro, as alterações à direita. Várias conversas rodam ao mesmo tempo.
const vscode = require("vscode"), fs = require("node:fs"), path = require("node:path");
const { Store, cut } = require("./store.js"), { SECRET } = require("./project.js");
const same = (a, b) => (process.platform === "win32" ? a?.toLowerCase() === b?.toLowerCase() : a === b);
const LEFT = `<aside id="left"><div class="top"><button id="newchat" class="row"></button><button id="addproj" class="row"></button><button id="autos" class="row"></button></div><div id="findbar"><input id="find" type="search" placeholder="Buscar conversa" aria-label="Buscar conversa"><button id="filter" class="flat" aria-haspopup="menu"></button></div><nav id="tree" aria-label="Projetos e conversas"></nav><div class="foot"><div id="newver"></div><button id="conf" class="row"></button><button id="usage" class="row"></button><button id="editor" class="row"></button></div></aside><header id="title"><button id="hideleft" class="flat"></button><span id="tname"></span><span id="tproj"></span><span class="gap"></span><button id="hideright" class="flat"></button></header>`;
const RIGHT = `<aside id="right"><nav id="tabs" role="tablist"></nav><div id="pane"><div id="cform"></div><div id="view"></div><div id="files"></div><div id="acts"></div><div id="links"></div></div></aside>`;
const MAX = 4;
class Hub {
  constructor({ projects, ...o }) { Object.assign(this, o); this.projectsApi = projects; this.list = [this.main]; this.active = null; this.panel = null; this.main.onpost = (m) => this.heard(this.main, m); this.open = new Set(this.ctx.globalState.get("projetosAbertos") || []); }
  all() { return this.list; }
  // Estado mostrado na lateral: rodando, esperando você, pronto sem ver, ou nada.
  state(c) { return c.cards.size ? "wait" : c.running ? "run" : this.unread(c.store?.cur?.id) ? "done" : ""; }
  // Não lidas e arquivadas ficam guardadas: continuam assim depois de fechar o Venom.
  ids(k) { return new Set(this.ctx.globalState.get(k) || []); }
  setId(k, id, on) { if (!id) return; const s = this.ids(k); if (s.has(id) === !!on) return; on ? s.add(id) : s.delete(id); return this.ctx.globalState.update(k, [...s].slice(-2000)); }
  unread(id) { return !!id && this.ids("naoLidas").has(id); }
  mark(c) { this.setId("naoLidas", c.store?.cur?.id, true); this.draw(); }
  full() { return this.list.filter((x) => x.running).length >= MAX; }
  fresh(root) { const c = this.make(root); c.onpost = (m) => this.heard(c, m); this.list.push(c); return c; }
  forgetChat(c) { c.agent.kill(); const i = this.list.indexOf(c); if (i > 0) this.list.splice(i, 1); }
  async openChat(x) { if (this.panel && this.active) { this.panel.reveal(); return this.chat(x.root, x.id); } this.want = x; await this.show(); }
  heard(c, m) {
    if (m.t === "busy") setTimeout(() => this.load?.(), 0);
    if (m.t === "busy" && !m.v && (c !== this.active || !this.panel?.visible) && c.store?.cur) this.setId("naoLidas", c.store.cur.id, true);
    if (["busy", "approve", "cloud", "questions", "answered", "user", "clear", "secret", "secretdone"].includes(m.t)) this.draw(); if (c === this.active && ["tooldone", "busy", "undone", "restored", "note", "commitDone", "commitGone"].includes(m.t)) this.right(); if (m.t === "titled") this.draw();
    // O que você deixou na fila de uma conversa que não está na tela segue quando ela termina.
    if (m.t === "busy" && !m.v && !c.views.size && c.parked?.length && !m.stopped && !m.failed) setTimeout(() => { if (!c.running && !c.views.size && c.parked?.length) { const x = c.parked.shift(); this.send(c, { ...x.job, v: x.v }); } }, 50);
  }
  say(m) { this.panel?.webview.postMessage(m); }
  send(c, m) { return c.run(() => c.on(m)).catch((e) => c.post({ t: "fail", v: e.message })); }
  async show(ask) {
    if (!this.panel && this.only && !this.here) {
      const other = async () => { const v = ask || this.want || { root: this.main.root }; this.want = null; return this.only.ring(v); };
      if (this.only.owner() || !this.only.take(this.answer)) { if (await other()) return; const a = await vscode.window.showWarningMessage("A tela de agentes está aberta em outra janela do Venom, e ela não respondeu.", "Abrir aqui mesmo assim"); if (!a) return; this.here = true; }
    }
    await this.ctx.globalState.update("telaAgentes", true); const tidy = () => { for (const c of ["workbench.action.closeSidebar", "workbench.action.closePanel", "workbench.action.closeAuxiliaryBar"]) vscode.commands.executeCommand(c).then(undefined, () => {}); }; if (this.panel) { this.panel.reveal(); return tidy(); }
    const p = (this.panel = vscode.window.createWebviewPanel("venom.agentes", "Agentes", vscode.ViewColumn.One, { enableScripts: true, retainContextWhenHidden: true })); p.iconPath = vscode.Uri.joinPath(this.ctx.extensionUri, "media", "icon.png");
    const own = p.webview; p.onDidDispose(() => { this.active?.detach(own); this.active = null; this.panel = null; this.here = false; this.only?.drop(); this.seen?.(false); }); p.onDidChangeViewState(() => { this.seen?.(p.active); if (p.visible && this.unread(this.active?.store?.cur?.id)) { this.setId("naoLidas", this.active.store.cur.id, false); this.draw(); } });
    p.webview.onDidReceiveMessage((m) => this.on(m).catch((e) => (this.active ? this.active.post({ t: "fail", v: e.message }) : vscode.window.showErrorMessage("Venom: " + e.message))));
    this.main.page(p.webview, true); tidy(); this.seen?.(true);
    // Aba fixada, sempre a primeira: Ctrl+F4 e o clique do meio não fecham.
    vscode.commands.executeCommand("workbench.action.pinEditor").then(undefined, () => {});
  }
  // Vai para o editor sem fechar a tela de agentes: ela continua na primeira aba e os agentes seguem trabalhando.
  async leave() {
    await vscode.commands.executeCommand("workbench.view.explorer"); await vscode.commands.executeCommand("venom.chat.focus"); const g = vscode.window.tabGroups.all.flatMap((x) => x.tabs), last = (this.lastFile && g.find((t) => t.input?.uri?.toString() === this.lastFile)) || g.find((t) => t.input instanceof vscode.TabInputText);
    if (last?.input?.uri) await vscode.window.showTextDocument(last.input.uri, { viewColumn: last.group.viewColumn, preview: false });
  }
  // O mesmo botão e o mesmo atalho vão e voltam.
  async toggle() { return this.panel?.active ? this.leave() : this.show(); }
  projects() { const l = this.projects_(), out = []; for (const p of l) { out.push(p); for (const c of this.pj.copies(p.root)) out.push({ root: c.root, name: c.title, of: p.root }); } return out; }
  projects_() { const cur = this.main.root; return this.pj.list().filter((x) => fs.existsSync(x.root) && !this.pj.origin(x.root)).sort((a, b) => same(b.root, cur) - same(a.root, cur) || b.at - a.at).map((x) => ({ root: x.root, name: path.basename(x.root) || x.root })); }
  get pj() { return this.projectsApi; }
  draw() { clearTimeout(this.dt); this.dt = setTimeout(() => this._draw(), 60); }
  _draw() {
    if (!this.panel) return; const live = (root) => this.list.filter((c) => same(c.root, root));
    const away = this.ids("arquivadas"), news = this.ids("naoLidas"), v = this.projects().map((p) => {
      const mine = live(p.root), saved = new Store(this.pj.base, p.root).list().slice(0, 200).map((x) => { const c = mine.find((y) => y.store?.cur?.id === x.id); return { id: x.id, title: x.title, at: x.at, state: c && (this.state(c) || !c.store?.cur?.run) ? this.state(c) : cut(c?.store?.cur || x) ? "cut" : news.has(x.id) ? "done" : "", away: away.has(x.id), on: !!c && c === this.active }; });
      for (const c of mine) if (c.store?.cur && !saved.some((x) => x.id === c.store.cur.id)) saved.unshift({ id: c.store.cur.id, title: c.store.cur.title, at: c.store.cur.at, state: this.state(c), on: c === this.active }); return { ...p, chats: saved, open: this.open.has(p.root) || same(p.root, this.active?.root) };
    });
    const a = this.active; this.say({ t: "hub", v, title: a?.store?.cur?.title || "", project: a?.root ? this.name(a.root) : "", root: a?.root || "", copy: !!(a?.root && this.pj.origin(a.root)) });
  }
  name(root) { const c = this.pj.origin(root); return c ? `${path.basename(c.of)} · ${c.title}` : path.basename(root); }
  known(root) { return this.projects().some((p) => same(p.root, root)); }
  // Busca dentro das conversas de todos os projetos. Uma busca nova cancela a anterior.
  async grep(q) { const n = (this.gn = (this.gn || 0) + 1), live = () => this.gn === n && !!this.panel, v = []; for (const c of this.list) c.store?.save(true); for (const p of this.projects()) { if (!live() || v.length >= 40) break; for (const x of await new Store(this.pj.base, p.root).grep(q, 40 - v.length, live)) v.push({ ...x, root: p.root, name: p.name }); } if (live()) this.say({ t: "found", q, v }); }
  // Troca a conversa da tela. As outras continuam rodando.
  pick(c) {
    if (!this.panel) return; const w = this.panel.webview; if (this.active !== c) { this.active?.detach(w); this.active = c; } this.setId("naoLidas", c.store?.cur?.id, false); if (c.root) this.open.add(this.pj.origin(c.root)?.of || c.root).add(c.root); if (!this.list.includes(c)) this.list.push(c); this.say({ t: "park" }); c.attach(w); for (const x of (c.parked || []).splice(0)) this.say({ t: "queued", ...x });
    // Conversas paradas não precisam manter um agente aberto na memória.
    const idle = this.list.filter((x) => x !== c && x !== this.main && !x.running && !x.cards.size); for (const x of idle.slice(0, -2)) { x.agent.kill(); if (!x.terms.list().some((t) => t.on) && !x.pend?.length) { x.agent.page.close(); x.store?.save(); this.list.splice(this.list.indexOf(x), 1); } } this.draw(); this.right();
  }
  blank(root) { const old = this.list.find((c) => c !== this.main && same(c.root, root) && !c.store?.cur); if (old) return this.pick(old); const c = this.make(root); c.onpost = (m) => this.heard(c, m); this.pick(c); }
  chat(root, id) {
    if (!this.known(root)) throw new Error("Este projeto não está na lista do Venom."); const c = this.list.find((x) => same(x.root, root) && x.store?.cur?.id === id); if (c) return this.pick(c);
    const n = this.make(root); n.onpost = (m) => this.heard(n, m); const x = n.store.open(id); n.agent.session = x.session; this.pick(n);
  }
  async add() {
    const f = (await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, openLabel: "Adicionar projeto" }))?.[0]?.fsPath; if (!f) return;
    if (!this.known(f)) { const a = await vscode.window.showWarningMessage(`Você confia em "${path.basename(f)}"?`, { modal: true, detail: `${f}\n\nO agente lê os arquivos e roda comandos nesta pasta. Se o projeto é seu, pode confiar. Se você baixou de alguém, olhe antes.` }, "Confiar e adicionar"); if (!a) return; this.pj.save([{ root: f, at: Date.now() }, ...this.pj.list()]); }
    this.open.add(f); this.blank(f); this.pj.refresh();
  }
  // Renomear ou apagar uma conversa pela lateral. Apagar manda para a lixeira.
  async edit(m) {
    if (!this.known(m.root)) return; const live = this.list.find((x) => same(x.root, m.root) && x.store?.cur?.id === m.id), st = live?.store || new Store(this.pj.base, m.root);
    if (m.a === "rename") { const v = String(m.v || "").trim().slice(0, 80); if (!v) return this.draw(); if (live) { live.store.cur.title = v; live.store.cur.named = true; live.store.save(true); } else { const c = st.open(m.id); c.title = v; c.named = true; st.save(true); } return this.draw(); }
    if (live?.running) throw new Error("Esta conversa está trabalhando. Pare antes de apagar."); for (const f of st.forget(m.id)) await this.trash(f); if (live) { live.reset(); if (live === this.active) this.draw(); } this.draw();
  }
  // Cópia de trabalho criada pelo próprio pedido, sem perguntas: o nome vem do que você escreveu.
  async inCopy(c, m) {
    const root = this.pj.origin(c.root)?.of || c.root; c.post({ t: "busy", v: true }); const text = m.v; if (!(await c.run(() => c.guardSecrets(m)))) { c.post({ t: "back", v: text }); return c.post({ t: "busy", v: false, stopped: true }); } try { const dir = await this.pj.for(c).copyOf(root, true, String(m.v).replace(/\s+/g, " ").slice(0, 40), (v) => c.post({ t: "status", v })); c.post({ t: "busy", v: false }); this.open.add(root); this.blank(dir); this.active.agent.kept = c.agent.kept; return this.send(this.active, { ...m, copy: undefined }); } catch (e) { c.post({ t: "busy", v: false }); throw e; }
  }
  // Alterações do projeto em relação ao último commit.
  right() { clearTimeout(this.rt); this.rt = setTimeout(() => this._right().catch(() => this.say({ t: "right", none: "O Git não respondeu." })), 400); }
  async _right() {
    const c = this.active; if (!this.panel || !c?.root) return this.say({ t: "right", none: "" }); const git = this.pj.git, g = await git.changes(c.root); if (c !== this.active) return; if (!g) return this.say({ t: "right", none: "Este projeto ainda não usa Git.", start: true, terms: c.terms.list() });
    await git.numbers(g); const files = g.files.slice(0, 300).map(({ file, state, add, del, secret }) => ({ file, state, add, del, secret })); if (c === this.active) this.say({ t: "right", files, more: Math.max(0, g.files.length - 300), branch: g.branch, copy: await this.ahead(c.root) });
  }
  // Só oferece trazer a cópia quando ela tem commit que o projeto ainda não tem.
  async ahead(root) { const o = this.pj.origin(root); if (!o) return false; return Number(await this.pj.git.run(o.of, ["rev-list", "--count", `HEAD..${o.branch}`]).catch(() => "1")) > 0; }
  async diff(file, big) {
    const c = this.active, g = await this.pj.git.changes(c.root), f = g?.files.find((x) => x.file === file); if (!f) return this.right(); if (SECRET.test(file)) throw new Error("Este arquivo guarda segredos. Abra pelo editor se precisar."); const now = path.join(g.top, file), old = f.state === "novo" ? "" : await this.pj.git.run(g.top, ["show", `HEAD:${f.old || file}`]).catch(() => "");
    const u = (q, t) => { const x = vscode.Uri.from({ scheme: "venom", path: "/" + path.basename(file), query: `${q}:${Date.now()}` }); this.DOCS.set(x.query, t); return x; };
    if (big) return vscode.commands.executeCommand("vscode.diff", u("commit", old), f.state === "apagado" ? u("apagado", "") : vscode.Uri.file(now), `${path.basename(file)} (desde o último commit)`, { preview: true });
    let next = ""; if (f.state !== "apagado") { if (fs.statSync(now).size > 1e6) throw new Error("Arquivo grande demais para mostrar aqui. Use Abrir no editor."); next = fs.readFileSync(now, "utf8"); } if (next.includes("\0")) return this.say({ t: "pane", kind: "diff", file, d: { lines: [" (arquivo binário)"], add: 0, del: 0 } });
    const d = this.lineDiff(old, next), n = d.lines.length; this.say({ t: "pane", kind: "diff", file, d: { ...d, lines: d.lines.slice(0, 1500), more: Math.max(0, n - 1500) + (d.more || 0) } });
  }
  // Abre um arquivo do projeto na lateral, só para ler.
  file(rel, edit) {
    const root = this.active.root, f = path.resolve(root, rel), r = path.relative(fs.realpathSync(root), fs.realpathSync(f)); if (r.startsWith("..") || path.isAbsolute(r)) throw new Error("Este arquivo fica fora do projeto."); if (SECRET.test(f)) throw new Error("Este arquivo guarda segredos e não é mostrado aqui.");
    if (edit) return void vscode.window.showTextDocument(vscode.Uri.file(f), { preview: true }); if (fs.statSync(f).size > 400000) throw new Error("Arquivo grande demais para mostrar aqui. Use Abrir no editor."); const v = fs.readFileSync(f, "utf8"); this.say({ t: "pane", kind: "file", file: rel, v: v.includes("\0") ? "(arquivo binário)" : v });
  }
  async on(m) {
    const c = this.active;
    if (m.t === "ready") { if (this.want && this.known(this.want.root)) { const w = this.want; this.want = null; try { return this.chat(w.root, w.id); } catch {} } if (this.newver) this.say({ t: "newver", v: this.newver }); const last = this.ctx.globalState.get("ultimaConversa"), l = this.projects(); if (this.main.root) return this.pick(this.main); if (last && this.known(last.root)) try { return this.chat(last.root, last.id); } catch {} if (l.length) return this.blank(l[0].root); this.draw(); return this.right(); }
    if (m.t === "hub") {
      if (m.a === "chat") return this.chat(m.root, m.id); if (m.a === "new") { const root = m.root || c?.root || this.projects()[0]?.root; if (!root) return this.add(); if (!this.known(root) && !same(root, this.main.root)) return; return this.blank(root); }
      if (m.a === "add") return this.add(); if (m.a === "editor") return this.leave(); if (m.a === "reload") return void (await vscode.commands.executeCommand("venom.reload")); if (m.a === "rename" || m.a === "forget") return this.edit(m); if (m.a === "autos") return void (await vscode.commands.executeCommand("venom.config", "automacoes")); if (m.a === "archive") { const c2 = this.list.find((x) => x.store?.cur?.id === m.id); if (m.v && (c2?.running || c2?.cards.size)) return this.draw(); await this.setId("arquivadas", String(m.id), m.v); if (m.v) await this.setId("naoLidas", String(m.id), false); return this.draw(); } if (m.a === "grep") return this.grep(String(m.v || "").slice(0, 200)); if (m.a === "readall") { await this.ctx.globalState.update("naoLidas", []); return this.draw(); } if (m.a === "usage") return this.main.openUsage(); if (m.a === "conf") return void (await vscode.commands.executeCommand("venom.config"));
      if (m.a === "fold") { m.v ? this.open.add(m.root) : this.open.delete(m.root); return void (await this.ctx.globalState.update("projetosAbertos", [...this.open].slice(-50))); }
      if (m.a === "park") { if (c && Array.isArray(m.v)) c.parked = m.v; return; } if (!c?.root) return;
      if (m.a === "diff") return this.diff(String(m.v), m.big); if (m.a === "file") return this.file(String(m.v), m.edit); if (m.a === "walk") return this.say({ t: "walk", v: (await this.walk(c.root)).slice(0, 4000) }); if (m.a === "terms") return this.say({ t: "terms2", v: [...c.terms.all.values()].map((t) => ({ id: t.id, command: t.command, on: t.on, text: t.text.slice(-20000) })) });
      if (m.a === "folder") return void (await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(c.root))); if (m.a === "window") { await this.ctx.globalState.update("abrirEditor", { root: c.root, at: Date.now() }); return this.pj.open(c.root, true); } if (m.a === "claude") return void (await require("./claude.js").open(c.root)); if (m.a === "terminal") return void vscode.window.createTerminal({ name: this.name(c.root), cwd: c.root }).show(); return;
    }
    if (!c) return; if (m.t === "openUsage") return this.main.openUsage(); 
    if (["send", "plan"].includes(m.t) && m.copy && !c.running && c.root) return this.inCopy(c, m);
    if (["send", "plan", "replan", "runplan", "steps"].includes(m.t) && !c.running) {
      if (!c.root) throw new Error("Adicione um projeto primeiro."); if (this.list.filter((x) => x.running).length >= MAX) { c.post({ t: "busy", v: false }); throw new Error(`Já há ${MAX} agentes trabalhando. Espere um terminar.`); }
      const other = this.list.find((x) => x !== c && x.running && same(x.root, c.root));
      if (other) {
        const a = await vscode.window.showWarningMessage("Outro agente já está mexendo neste projeto.", { modal: true, detail: `"${other.store?.cur?.title || "Outra conversa"}" está em andamento. Em uma cópia, os dois trabalham sem se atrapalhar, e depois você traz as mudanças para o projeto. A cópia parte do último commit.` }, "Usar uma cópia", "Rodar junto mesmo assim");
        if (!a) return c.post({ t: "busy", v: false }); if (a === "Usar uma cópia") { if (c.store?.cur && m.t !== "send" && m.t !== "plan") { c.post({ t: "busy", v: false }); throw new Error("Este plano foi feito no projeto original. Rode quando o outro agente terminar."); } return this.inCopy(c, m); }
      }
    }
    if (["send", "plan"].includes(m.t)) setTimeout(() => { if (c.store?.cur) this.ctx.globalState.update("ultimaConversa", { root: c.root, id: c.store.cur.id }); }, 500);
    if (["answer", "cloud", "questions"].includes(m.t)) setTimeout(() => this.draw(), 100); return this.send(c, m);
  }
}
module.exports = { Hub, LEFT, RIGHT };
