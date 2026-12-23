"use strict";
// Ctrl+K: muda o trecho selecionado (ou escreve na linha do cursor) sem sair do arquivo. Mostra o antes e o depois e espera você aceitar.
const vscode = require("vscode"), path = require("node:path");
const { SECRET } = require("./project.js");
// Tira a cerca de código que alguns modelos põem em volta e acerta o recuo quando ele vem zerado.
function tidy(out, old) {
  let s = String(out || "").replace(/\r\n/g, "\n"); const f = /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(s) || /```[^\n]*\n([\s\S]*?)\n```/.exec(s); if (f) s = f[1]; s = s.replace(/^\n+/, "").replace(/\s+$/, "");
  const pad = (t) => /^[ \t]*/.exec(t.split("\n").find((l) => l.trim()) || "")[0], want = pad(old), has = pad(s); if (s && want && !has) s = s.split("\n").map((l) => (l.trim() ? want + l : l)).join("\n"); return s;
}
// Aplica os blocos de edição no arquivo. Sem blocos, a resposta substitui o trecho marcado.
function apply(file, out, l) {
  const text = String(out || "").replace(/\r\n/g, "\n"), re = /<{5,}[^\n]*\n([\s\S]*?)\n?={5,}[^\n]*\n([\s\S]*?)\n?>{5,}[^\n]*/g; let m, next = file, n = 0; const near = file.split("\n").slice(0, l.line).join("\n").length;
  while ((m = re.exec(text))) {
    n++; const a = m[1], b = m[2]; if (!a.trim()) { if (l.insert) { next = put(next, l, tidy(b, l.old)); continue; } throw new Error("O modelo não disse onde mudar. Tente de novo."); }
    const spots = []; for (let i = next.indexOf(a); i >= 0; i = next.indexOf(a, i + 1)) spots.push(i);
    if (spots.length) { const i = spots.reduce((x, y) => (Math.abs(y - near) < Math.abs(x - near) ? y : x)); next = next.slice(0, i) + b + next.slice(i + a.length); continue; }
    // O modelo às vezes erra só os espaços: procura as mesmas linhas ignorando o recuo.
    const L = next.split("\n"), A = a.split("\n").map((x) => x.trim()); let i = -1; for (let k = 0; k + A.length <= L.length; k++) if (A.every((x, j) => L[k + j].trim() === x)) { i = k; break; } if (i < 0) throw new Error("O modelo citou linhas que não estão no arquivo. Nada foi mudado; tente de novo.");
    const pad = /^[ \t]*/.exec(L[i])[0], had = /^[ \t]*/.exec(a)[0]; L.splice(i, A.length, ...b.split("\n").map((x) => (x.startsWith(had) && x.trim() ? pad + x.slice(had.length) : x))); next = L.join("\n");
  }
  if (n) return next; if (/<{5,}|>{5,}/.test(text)) throw new Error("A resposta do modelo veio quebrada. Tente de novo."); const now = tidy(text, l.old); if (!now) throw new Error("O modelo não devolveu código. Tente explicar de outro jeito."); return put(file, l, now);
}
function put(file, l, now) { const L = file.split("\n"); L.splice(l.line, l.old.split("\n").length, ...now.split("\n")); return L.join("\n"); }
// Menor faixa de linhas inteiras que difere entre o arquivo de antes e o de depois.
function span(a, b) {
  const x = a.split("\n"), y = b.split("\n"); let s = 0, e = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  if (x.length - e - s < 1 || y.length - e - s < 1) { if (s > 0) s--; else e--; } return { line: s, old: x.slice(s, x.length - e).join("\n"), now: y.slice(s, y.length - e).join("\n") };
}
class Inline {
  constructor(chat, h) {
    Object.assign(this, { chat, h }); this.live = null; this.ev = new vscode.EventEmitter(); this.onDidChangeCodeLenses = this.ev.event;
    this.mark = vscode.window.createTextEditorDecorationType({ isWholeLine: true, backgroundColor: new vscode.ThemeColor("diffEditor.insertedLineBackground"), overviewRulerColor: new vscode.ThemeColor("charts.green") });
    this.wait = vscode.window.createTextEditorDecorationType({ isWholeLine: true, opacity: "0.45" });
  }
  provideCodeLenses(doc) {
    const l = this.live; if (!l || l.doc !== doc) return []; const at = new vscode.Range(l.line, 0, l.line, 0), b = (title, command) => new vscode.CodeLens(at, { title, command });
    return l.busy ? [b(`$(loading~spin) Escrevendo… ${Math.round((Date.now() - l.t0) / 1000)} s · Cancelar (Esc)`, "venom.inline.no")] : [b("$(check) Aceitar (Ctrl+Enter)", "venom.inline.yes"), b("$(discard) Desfazer (Esc)", "venom.inline.no"), b("$(diff) Ver antes e depois", "venom.inline.diff"), b("$(edit) Ajustar", "venom.inline.again")];
  }
  state(l) { this.live = l; vscode.commands.executeCommand("setContext", "venom.inline", !!l && !l.busy); vscode.commands.executeCommand("setContext", "venom.inlineBusy", !!l?.busy); this.ev.fire(); }
  paint(ed, l) { ed.setDecorations(this.mark, l && !l.busy && l.now !== null ? this.fresh(l).map((i) => new vscode.Range(l.line + i, 0, l.line + i, 0)) : []); ed.setDecorations(this.wait, l?.busy && l.old ? [new vscode.Range(l.line, 0, l.line + l.old.split("\n").length - 1, 0)] : []); }
  editor(doc) { return vscode.window.visibleTextEditors.find((e) => e.document === doc); }
  range(l, text) { return new vscode.Range(l.line, 0, l.line + text.split("\n").length - 1, 1e6); }
  // O trecho ainda está onde deixamos? Procura também um pouco acima e abaixo, se você editou outras linhas.
  locate(l) { const n = l.now.split("\n").length, get = (i) => (i >= 0 && i + n <= l.doc.lineCount ? l.doc.getText(new vscode.Range(i, 0, i + n - 1, 1e6)).replace(/\r\n/g, "\n") : null); for (let d = 0; d < 400; d++) for (const i of d ? [l.line - d, l.line + d] : [l.line]) if (get(i) === l.now) { l.line = i; return true; } return false; }
  async replace(l, from, to) { const w = new vscode.WorkspaceEdit(); w.replace(l.doc.uri, this.range(l, from), to); if (!(await vscode.workspace.applyEdit(w))) throw new Error("O editor não deixou alterar o arquivo."); }
  async start() {
    const ed = vscode.window.activeTextEditor; if (!ed || ed.document.uri.scheme !== "file") throw new Error("Abra um arquivo e selecione o trecho que quer mudar."); if (this.live?.busy) return; if (this.live) await this.accept();
    const doc = ed.document; if (SECRET.test(doc.fileName)) throw new Error("Este arquivo guarda segredos. O Venom não envia nem altera."); const s = ed.selection, a = s.start.line, z = s.end.character === 0 && s.end.line > a ? s.end.line - 1 : s.end.line, old = s.isEmpty ? "" : doc.getText(new vscode.Range(a, 0, z, 1e6)).replace(/\r\n/g, "\n");
    if (old.length > 24000) throw new Error("Trecho grande demais. Selecione até umas 500 linhas ou use o agente."); const insert = s.isEmpty; if (insert && doc.lineAt(a).text.trim()) return this.ask(ed, { doc, line: a, old: doc.lineAt(a).text, insert: false });
    return this.ask(ed, { doc, line: a, old: insert ? doc.lineAt(a).text : old, insert });
  }
  async ask(ed, l, last = "") {
    const n = l.old.split("\n").length, sel = { line: l.line, old: l.old, insert: l.insert }, want = await vscode.window.showInputBox({ title: l.insert ? "O que escrever aqui?" : `O que mudar ${n === 1 ? "aqui" : `nestas ${n} linhas`}?`, prompt: "Enter envia. Esc cancela. Se precisar, o Venom também ajusta outras partes deste arquivo.", placeHolder: "Ex.: trate o erro e mostre uma mensagem", value: last, ignoreFocusOut: true }); if (!want?.trim()) return;
    const ac = (this.ac = new AbortController()), t0 = Date.now(); l = { ...l, sel, want, busy: true, now: null, t0 }; this.state(l); this.paint(ed, l); const v = l.doc.version, late = setTimeout(() => { l.late = true; ac.abort(); }, 60000), tick = setInterval(() => this.ev.fire(), 1000);
    try {
      const out = await this.write(l, ac.signal); if (ac.signal.aborted) return; if (l.doc.version !== v) throw new Error("O arquivo mudou enquanto o modelo escrevia. Tente de novo.");
      const file = l.doc.getText().replace(/\r\n/g, "\n"), next = apply(file, out, l); if (next === file) { this.done(l); return void vscode.window.showInformationMessage("O modelo não achou o que mudar aqui."); }
      Object.assign(l, span(file, next)); await this.replace(l, l.old, l.now); l.busy = false; this.h.log(`Ctrl+K ${((Date.now() - t0) / 1000).toFixed(1)} s`); this.state(l); const e = this.editor(l.doc); if (e) { const at = l.line + (this.fresh(l)[0] ?? 0); e.selection = new vscode.Selection(at, 0, at, 0); e.revealRange(new vscode.Range(at, 0, at, 0), vscode.TextEditorRevealType.InCenterIfOutsideViewport); this.paint(e, l); }
    } catch (e) { this.done(l); if (l.late) throw new Error("O modelo passou de 1 minuto e eu parei. Tente um pedido mais direto."); if (!ac.signal.aborted) throw e; } finally { clearTimeout(late); clearInterval(tick); if (l.busy) this.done(l); }
  }
  // Linhas novas dentro do trecho mudado, para pintar só o que mudou.
  fresh(l) { const out = []; let i = 0; for (const [k] of this.h.ops(l.old, l.now)) { if (k === "+") out.push(i); if (k !== "-") i++; } return out; }
  prompt(l) {
    const all = l.doc.getText().replace(/\r\n/g, "\n").split("\n"), n = l.old.split("\n").length; let a = 0, z = all.length; if (all.join("\n").length > 60000) { a = Math.max(0, l.line - 400); z = Math.min(all.length, l.line + n + 400); }
    const where = `linhas ${l.line + 1} a ${l.line + n}`, rules = this.h.rules?.() || "";
    return { sys: `Você edita um arquivo de código. Responda rápido e SOMENTE com blocos de edição, sem explicação, neste formato exato:\n<<<<<<< ANTES\n(linhas copiadas do arquivo, iguais, o mínimo para achar o lugar)\n=======\n(linhas novas)\n>>>>>>> DEPOIS\nUse um bloco para cada lugar que muda. O usuário marcou um trecho, que é onde ele está olhando; se o pedido depender de outra parte do arquivo, mude lá. Faça a menor mudança que atende o pedido e mantenha o recuo e o estilo.${l.insert ? " O cursor está em uma linha vazia: para só escrever código novo ali, devolva apenas esse código, sem blocos." : ""}${rules ? `\n\nRegras do projeto:\n${rules}` : ""}`, user: `Arquivo: ${path.basename(l.doc.fileName)} (${l.doc.languageId})\n<arquivo>\n${all.slice(a, z).join("\n")}\n</arquivo>\n\n${l.insert ? `Cursor na linha ${l.line + 1}, vazia, logo depois de: ${JSON.stringify(all.slice(0, l.line).reverse().find((x) => x.trim()) || "")}` : `Trecho marcado, ${where}:\n${l.old}`}\n\nPedido: ${l.want}` };
  }
  async write(l, signal) {
    const { sys, user } = this.prompt(l), a = this.chat.agent, c = this.h.cfg();
    if (c.get("cloudModel") && ["auto", "cloud"].includes(c.get("routing"))) { await a.start(); if (a.bridge && ((await a.always()) || (!this.chat.running && (await vscode.commands.executeCommand("venom.focus"), await a.consent())))) return a.oneShot("venom-rapido", sys, [{ text: user }], signal); }
    const r = await this.h.ollama("/api/chat", { model: c.get("model"), stream: false, think: false, options: { temperature: 0.1, num_ctx: c.get("contextWindow"), num_predict: 4000 }, messages: [{ role: "system", content: sys }, { role: "user", content: user }] }, signal); return r.message?.content;
  }
  done(l) { if (this.live && this.live.doc === l.doc) this.state(null); const e = this.editor(l.doc); if (e) this.paint(e, null); }
  async accept() { const l = this.live; if (l && !l.busy) this.done(l); }
  async reject() { const l = this.live; if (!l) return; if (l.busy) { this.ac?.abort(); return this.done(l); } if (!this.locate(l)) { this.done(l); throw new Error("Você mexeu nesse trecho depois. Use Ctrl+Z para voltar."); } await this.replace(l, l.now, l.old); this.done(l); return l; }
  async again() { const l = await this.reject(), ed = l && this.editor(l.doc); if (ed) await this.ask(ed, { doc: l.doc, ...l.sel }, l.want); }
  async diff() { const l = this.live; if (!l || l.busy || !this.locate(l)) return; const all = l.doc.getText(), eol = l.doc.eol === 2 ? "\r\n" : "\n", a = l.doc.offsetAt(new vscode.Position(l.line, 0)), old = all.slice(0, a) + l.old.replace(/\n/g, eol) + all.slice(a + l.now.replace(/\n/g, eol).length), u = vscode.Uri.from({ scheme: "venom", path: "/" + path.basename(l.doc.fileName), query: "trecho:" + Date.now() }); (this.chat.docs ??= new Map()).set(u.query, old); await vscode.commands.executeCommand("vscode.diff", u, l.doc.uri, `${path.basename(l.doc.fileName)} (antes e depois)`, { preview: true }); }
}
module.exports = { Inline, tidy, apply, span };
