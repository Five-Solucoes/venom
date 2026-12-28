"use strict";
// Prevê a sua próxima edição. Usa a nuvem que você conectou e liberou no projeto; sem ela, os modelos abertos Sweep Next Edit pelo Ollama.
// O formato dos pedidos ao modelo do PC segue a biblioteca sweep-autocomplete, da Sweep AI (Apache 2.0). Veja instalador/licencas.txt.
const path = require("node:path"), { SECRET } = require("./project.js"), fast = require("./fast.js");
const MODELS = { small: "hf.co/sweepai/sweep-next-edit-0.5B:Q8_0", big: "hf.co/sweepai/sweep-next-edit-1.5B:Q8_0" };
const STOP = ["<|endoftext|>", "<|file_sep|>", "</s>"], split = (t) => t.replace(/\r\n?/g, "\n").split("\n"), same = (a, b) => a.join("\n") === b.join("\n");

// Diferença entre dois textos em um bloco só: corta as linhas iguais do começo e do fim.
function block(a, b) { let i = 0, j = 0; const n = Math.min(a.length, b.length); while (i < n && a[i] === b[i]) i++; while (j < n - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return { at: i, old: a.slice(i, a.length - j), now: b.slice(i, b.length - j), after: a.slice(a.length - j) }; }
// Trechos que mudaram entre duas janelas pequenas (menor sequência comum).
function hunks(a, b) {
  const m = a.length, n = b.length, t = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1)); for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = []; let i = 0, j = 0, h = null; while (i < m || j < n) { if (i < m && j < n && a[i] === b[j]) { h = null; i++; j++; continue; } if (!h) out.push((h = { at: i, old: [], now: [] })); if (j >= n || (i < m && t[i + 1][j] >= t[i][j + 1])) h.old.push(a[i++]); else h.now.push(b[j++]); } return out;
}

// O que você mudou há pouco, em ordem. Fica só na memória.
class History {
  constructor(now = Date.now) { this.docs = new Map(); this.list = []; this.now = now; }
  see(uri, text) { if (!this.docs.has(uri)) { if (this.docs.size > 40) this.docs.delete(this.docs.keys().next().value); const l = split(text); this.docs.set(uri, { first: l, base: l, text: l, at: 0, line: -1 }); } return this.docs.get(uri); }
  change(uri, file, text, line) {
    const d = this.see(uri, text), t = this.now(), l = split(text); if (same(l, d.text)) return; if (Math.abs(l.length - d.text.length) > 200) { d.first = d.base = d.text = l; return; } // colou ou formatou o arquivo todo
    if (d.line >= 0 && (Math.abs(line - d.line) > 6 || t - d.at > 20000)) this.close(d, file); d.text = l; d.at = t; d.line = line; this.last = uri;
  }
  close(d, file) { const h = this.hunk(d, file); if (h) { this.list.push(h); this.list = this.list.slice(-8); } d.base = d.text; }
  hunk(d, file) { const b = block(d.base, d.text); if (b.old.join("").trim() === b.now.join("").trim()) return null; const up = b.at ? [d.base[b.at - 1]] : [], dn = b.after.slice(0, 1); return { file, at: b.at, old: b.old, now: b.now, ctxOld: [...up, ...b.old, ...dn].join("\n"), ctxNow: [...up, ...b.now, ...dn].join("\n") }; }
  // Mudanças recentes de todos os arquivos, mais a que você está fazendo agora.
  recent(uri, file) { const d = this.docs.get(uri), h = d && this.hunk(d, file); return { live: h, all: [...this.list, ...(h ? [h] : [])].slice(-6) }; }
}

// Pedaço estável do arquivo: anda de 60 em 60 linhas, para o Ollama reaproveitar o que já leu.
function around(l, line, size = 180) { if (l.length <= size) return l.join("\n"); const s = Math.max(0, Math.round((line - size / 2) / 60) * 60); return l.slice(s, s + size).join("\n"); }
function ask(model, d, file, line, ch, all) {
  const old = /1\.5/.test(model), [up, down] = old ? [10, 10] : [2, 5], l = d.text; let s = Math.max(0, line - up), e = Math.min(l.length, line + down + 1); if (!old) { while (s < line && !l[s].trim()) s++; while (e > line + 1 && !l[e - 1].trim()) e--; }
  const win = l.slice(s, e); if (win.some((x) => x.length > 400)) return null; const mark = [...win]; mark[line - s] = mark[line - s].slice(0, ch) + "<|cursor|>" + mark[line - s].slice(ch);
  let prev = win.join("\n"); for (const h of [...all].reverse()) { if (h.file !== file) continue; const a = h.ctxNow, b = h.now.join("\n"); if (a.trim() && prev.includes(a)) prev = prev.replace(a, () => h.ctxOld); else if (b.trim() && prev.includes(b)) prev = prev.replace(b, () => h.old.join("\n")); else break; }
  const n0 = line - s + 1, n1 = n0 + win.length, head = around(d.first, line), T = "<|file_sep|>";
  const text = old
    ? [`${T}${file}`, head, ...all.map((h) => `${T}${h.file}.diff\noriginal:\n${h.ctxOld}\nupdated:\n${h.ctxNow}`), `${T}original/${file}`, prev, `${T}current/${file}`, win.join("\n"), `${T}updated/${file}`].join("\n")
    : `${T}${file}\n${head}\n${all.map((h) => `${T}${h.file}:${h.at + 1}:${h.at + Math.max(1, h.old.length)}\noriginal:\n${h.ctxOld}\nupdated:\n${h.ctxNow}`).join("\n")}\n${T}original/${file}:${n0}:${n1}\n${prev}\n${T}current/${file}:${n0}:${n1}\n${mark.join("\n")}\n${T}updated/${file}:${n0}:${n1}\n`;
  return /<\|(endoftext|fim_|im_)/.test(win.join("")) ? null : { text, win, s };
}
// Pedido para a nuvem: o arquivo em volta, as mudanças recentes e um trecho com linhas numeradas.
function askFar(d, file, line, ch, all) {
  const l = d.text, s = Math.max(0, line - 12), win = l.slice(s, line + 21); if (win.some((x) => x.length > 600)) return null; const mark = win.map((x, i) => `${s + i + 1}|${s + i === line ? x.slice(0, ch) + "<|cursor|>" + x.slice(ch) : x}`), up = l.slice(Math.max(0, s - 60), s).map((x) => x.slice(0, 200)).join("\n"), dn = l.slice(line + 21, line + 51).map((x) => x.slice(0, 200)).join("\n");
  const diff = all.map((h) => `${h.file}, linha ${h.at + 1}\n${h.old.map((x) => "- " + x).join("\n")}${h.old.length ? "\n" : ""}${h.now.map((x) => "+ " + x).join("\n")}`.slice(0, 1500)).join("\n\n");
  return { text: `Arquivo: ${file}\n\n${up ? `Antes do trecho:\n${up}\n\n` : ""}${dn ? `Depois do trecho:\n${dn}\n\n` : ""}Mudanças recentes:\n${diff || "(nenhuma)"}\n\nTrecho:\n${mark.join("\n")}`, win, s };
}
// Transforma a resposta em uma edição só, a mais perto do cursor. Na dúvida, não sugere nada.
function read(answer, q, line, ch, live) {
  let t = answer.replace(/<\|cursor\|>/g, "").replace(/\r/g, "").replace(/^\n(?=[\s\S])/, "").split("<|")[0].replace(/ ?No newline at end of file\s*$/, "").replace(/\s+$/, ""); if (!t.trim()) return null;
  const a = [...q.win], b = t.split("\n").map((x) => x.replace(/[ \t]+$/, "")); while (a.length && !a[a.length - 1].trim()) a.pop(); const clean = a.map((x) => x.replace(/[ \t]+$/, "")), rel = line - q.s;
  if (clean[rel] !== undefined && a[rel] !== clean[rel]) { const i = b.indexOf(clean[rel]); if (i >= 0 && b.length === clean.length) b[i] = clean[rel]; } // espaço que você acabou de digitar não é mudança
  if (b.length - clean.length > 20 || clean.length - b.length > 4) return null;
  const hs = hunks(clean, b).filter((h) => h.old.join("").replace(/\s/g, "") !== h.now.join("").replace(/\s/g, "")); if (!hs.length) return null;
  const undo = (h) => live && h.old.join("\n").trim() === live.now.join("\n").trim() && h.now.join("\n").trim() === live.old.join("\n").trim(); // desfaria o que você acabou de fazer
  const good = hs.filter((h) => !undo(h) && !(!h.old.length && h.at <= rel && h.at > 0 && clean[rel]?.trim() && h.at !== rel + 1)); if (!good.length) return null;
  const h = good.sort((x, y) => near(x) - near(y))[0], at = q.s + h.at; function near(x) { const end = x.at + Math.max(0, x.old.length - 1); return x.at <= rel && end >= rel ? 0 : x.at > rel ? x.at - rel : (rel - end) * 1.5; }
  // Só completa a linha do cursor: vira texto cinza comum.
  if (h.old.length >= 1 && h.at === rel) { const cur = a[rel], pre = cur.slice(0, ch), post = cur.slice(ch).replace(/[ \t]+$/, ""), full = h.now.join("\n"), rest = h.old.slice(1).join("\n"); if (h.now[0].startsWith(pre) && !rest && full.length > cur.trimEnd().length && full.endsWith(post) && full.length >= pre.length + post.length) return { ghost: full.slice(pre.length, full.length - post.length), line, ch }; }
  if (!h.old.length) return h.at === rel + 1 && ch >= clean[rel].length ? { ghost: "\n" + h.now.join("\n"), line, ch } : { edit: true, line: at, end: at, text: h.now.join("\n") + "\n", insert: true };
  return { edit: true, line: at, end: at + h.old.length, text: h.now.join("\n"), del: !h.now.length };
}
// Nome trocado agora e que ainda aparece longe do cursor: o próximo lugar para olhar.
function elsewhere(d, live, line, size) {
  if (!live) return -1; const w = (l) => { const m = new Map(); for (const x of l.join("\n").match(/[A-Za-z_$][\w$]{2,}/g) || []) m.set(x, (m.get(x) || 0) + 1); return m; }, o = w(live.old), n = w(live.now), less = (a, b) => [...a].filter(([x, k]) => k > (b.get(x) || 0)).map(([x]) => x), gone = less(o, n), came = less(n, o); if (gone.length !== 1 || came.length !== 1) return -1;
  const re = new RegExp(`(?<![\\w$])${gone[0].replace(/\$/g, "\\$")}(?![\\w$])`); let best = -1; d.text.forEach((x, i) => { if (Math.abs(i - line) > size && re.test(x) && (best < 0 || Math.abs(i - line) < Math.abs(best - line))) best = i; }); return best;
}

class Next {
  constructor(vscode, h) { this.v = vscode; this.h = h; this.hist = new History(); this.fail = 0; this.load = null; this.ready = false; for (const d of vscode.workspace.textDocuments) this.open(d); }
  ok(d) { return d.uri.scheme === "file" && !this.hidden?.(d.fileName) && !SECRET.test(d.fileName) && d.lineCount < 12000 && !/\.(log|lock|min\.\w+)$|package-lock\.json$/.test(d.fileName); }
  open(d) { if (this.ok(d)) this.hist.see(String(d.uri), d.getText()); }
  name(d) { return this.v.workspace.asRelativePath(d.uri, false).replace(/\\/g, "/"); }
  changed(e) { const c = e.contentChanges.at(-1); if (c && this.ok(e.document)) this.hist.change(String(e.document.uri), this.name(e.document), e.document.getText(), c.range.start.line); }
  get model() { return this.h.cfg().get("autocomplete.next") || ""; }
  on() { return !!this.model && Date.now() > this.fail; }
  // De onde vem a sugestão agora: a nuvem primeiro, o PC só quando não houver outra.
  async from(doc) { try { if (Date.now() > (this.farFail || 0) && (await this.h.far?.(doc))) return "far"; } catch {} return this.on() ? "near" : ""; }
  async run(q, signal) {
    const t0 = Date.now(), r = await this.h.ollama("/api/generate", { model: this.model, prompt: q.text, raw: true, stream: false, keep_alive: "30m", options: { temperature: 0, num_ctx: 6144, num_predict: Math.min(700, 80 + Math.ceil(q.win.join("\n").length / 2)), stop: STOP } }, signal);
    this.ready = true; this.h.log(`tab ${((Date.now() - t0) / 1000).toFixed(2)} s, leu ${r.prompt_eval_count ?? 0} em ${Math.round((r.prompt_eval_duration || 0) / 1e6)} ms, escreveu ${r.eval_count ?? 0} em ${Math.round((r.eval_duration || 0) / 1e6)} ms`); return r.done_reason === "length" ? "" : r.response || "";
  }
  async suggest(doc, pos, signal, far) {
    const uri = String(doc.uri), file = this.name(doc), d = this.hist.see(uri, doc.getText()); if (!same(d.text, split(doc.getText()))) this.hist.change(uri, file, doc.getText(), pos.line); const { live, all } = this.hist.recent(uri, file); if (!all.length && !far) return null;
    const away = async (line, ch) => { const q = askFar(d, file, line, ch, all); if (!q) return null; const all2 = fast.parseAll(await this.h.fast.ask(q.text, signal)), t = fast.applyAll(all2, q.win, q.s); if (t === null) return null; const r = read(t, q, line, ch, live); this.keep(uri, d.text, q, t, r); return r; };
    { const r = far && this.next(uri, d.text, pos.line); if (r) return r; }
    const one = far ? away : async (line, ch) => { const q = ask(this.model, d, file, line, ch, all); return q && read(await this.run(q, signal), q, line, ch, live); };
    const here = await one(pos.line, pos.character); if (here || signal.aborted) return here; const there = elsewhere(d, live, pos.line, far ? 20 : 5); if (there < 0) return null; const r = await one(there, d.text[there].length); return r?.ghost ? null : r;
  }
  // As outras trocas que vieram na mesma resposta ficam guardadas: o próximo Tab sai na hora. Só valem as que não mudam o número de linhas.
  keep(uri, now, q, t, first) {
    this.plan = null; const b = t.split("\n"); if (!first?.edit || b.length !== q.win.length) return; const l = hunks(q.win, b).filter((h) => h.old.length === h.now.length).map((h) => ({ line: q.s + h.at, old: h.old, now: h.now })); if (l.length > 1) this.plan = { uri, size: now.length, l, at: Date.now() };
  }
  next(uri, text, line) {
    const p = this.plan; if (!p) return null; const is = (e, k) => e[k].every((x, i) => text[e.line + i] === x), left = p.l.filter((e) => is(e, "old")); if (p.uri !== uri || p.size !== text.length || Date.now() - p.at > 120000 || !left.length || left.length === p.l.length || p.l.some((e) => !is(e, "old") && !is(e, "now"))) { this.plan = null; return null; }
    const e = left.sort((a, b) => (a.line >= line ? a.line - line : 1e6 + line - a.line) - (b.line >= line ? b.line - line : 1e6 + line - b.line))[0]; return { edit: true, line: e.line, end: e.line + e.old.length, text: e.now.join("\n") };
  }
  // Um pedido por vez. O mesmo texto e o mesmo lugar reaproveitam a conta que já está andando.
  fly(doc, pos, far) {
    const key = `${doc.uri}|${doc.version}|${pos.line}:${pos.character}|${!!far}`; if (this.fl?.key === key) return this.fl; this.fl?.ac.abort(); const ac = new AbortController(), k = setTimeout(() => ac.abort(), far ? 12000 : this.ready ? 8000 : 90000), f = (this.fl = { key, ac }); f.p = this.suggest(doc, pos, ac.signal, far).finally(() => clearTimeout(k)); f.p.catch(() => {}); return f;
  }
  // No formato do editor. Edição fora do cursor aparece como prévia, e o Tab leva até ela.
  item(doc, r) {
    const { Range, Position, InlineCompletionItem } = this.v; if (r.ghost !== undefined) return new InlineCompletionItem(r.ghost, new Range(r.line, r.ch, r.line, r.ch)); const last = doc.lineCount - 1; let range, text = r.text;
    if (r.insert) { if (r.line > last) { range = new Range(last, doc.lineAt(last).text.length, last, doc.lineAt(last).text.length); text = "\n" + text.replace(/\n$/, ""); } else range = new Range(r.line, 0, r.line, 0); } else if (r.del && r.end <= last) range = new Range(new Position(r.line, 0), new Position(r.end, 0)); else range = new Range(new Position(r.line, 0), doc.lineAt(Math.min(last, r.end - 1)).range.end);
    const i = new InlineCompletionItem(text, range); i.isInlineEdit = true; i.showInlineEditMenu = false; return i;
  }
}
module.exports = { askFar, Next, History, MODELS, ask, read, elsewhere, hunks, block };
