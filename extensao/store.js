"use strict";
// Conversas salvas por projeto, só neste computador, e pontos de restauração dos arquivos.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const KEEP = new Set(["user", "steer", "delta", "thinking", "thought", "tool", "tooldone", "note", "test", "endmsg", "fail", "undone", "usage", "plan", "planned", "planstep", "answered", "shot"]);
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
// Grava em arquivo temporário e troca: se o editor fechar no meio, a conversa antiga continua inteira.
const write = (f, v) => { const t = f + ".tmp"; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, f); };
// Tira acentos sem mudar o tamanho do texto, para o trecho achado cair no lugar certo.
const flat = (s) => String(s).replace(/[\u00c0-\u017f]/g, (c) => c.normalize("NFD")[0]).toLowerCase(), seen = new Map();
// A tarefa ficou pela metade? Só quando o Venom que rodava ela não existe mais: outra janela pode estar trabalhando nela agora.
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const cut = (c) => !!c?.run && c.run.pid !== process.pid && !alive(c.run.pid);
class Store {
  constructor(base, root) { this.dir = path.join(base, "conversas", crypto.createHash("sha256").update(process.platform === "win32" ? root.toLowerCase() : root).digest("hex").slice(0, 16)); this.root = root; this.cur = null; }
  file(id, kind = "json") { if (!/^[a-z0-9]+$/.test(id)) throw new Error("Conversa inválida."); return path.join(this.dir, `${id}.${kind}`); }
  list() { return read(path.join(this.dir, "lista.json"), []).filter((x) => fs.existsSync(this.file(x.id))).sort((a, b) => b.at - a.at); }
  // Procura dentro das conversas, sem diferenciar acento nem maiúscula. Devolve um trecho de cada uma.
  async grep(q, max = 20, live = () => true) {
    const want = flat(q).trim(), out = []; if (want.length < 3) return out;
    for (const c of this.list()) {
      if (out.length >= max || !live()) break; const f = this.file(c.id); let k; try { const st = await fs.promises.stat(f), key = st.mtimeMs + ":" + st.size, old = seen.get(f); if (old?.key === key) k = old; else { const j = JSON.parse(await fs.promises.readFile(f, "utf8")); k = { key, v: (j.events || []).filter((e) => (e.t === "user" || e.t === "steer" || e.t === "delta") && typeof e.v === "string").map((e) => ({ me: e.t !== "delta", v: e.v.replace(/\s+/g, " ").slice(0, 60000) })) }; seen.delete(f); seen.set(f, k); while (seen.size > 300) seen.delete(seen.keys().next().value); } } catch { continue; }
      for (const e of k.v) { const i = flat(e.v).indexOf(want); if (i < 0) continue; const a = Math.max(0, i - 30), b = i + want.length + 60; out.push({ id: c.id, title: c.title, at: c.at, me: e.me, text: (a ? "…" : "") + e.v.slice(a, b).trim() + (b < e.v.length ? "…" : "") }); break; }
    } return out;
  }
  begin(text) { fs.mkdirSync(this.dir, { recursive: true }); const id = Date.now().toString(36) + crypto.randomBytes(3).toString("hex"); this.cur = { id, title: text.replace(/\s+/g, " ").trim().slice(0, 80), at: Date.now(), events: [], session: null }; this.points = []; return this.cur; }
  // Junta os pedacinhos de texto em um evento só, para o arquivo não crescer à toa.
  add(m) {
    const c = this.cur; if (!c || !KEEP.has(m.t)) return; const l = c.events.at(-1);
    if ((m.t === "delta" || m.t === "thought") && l?.t === m.t) l.v += m.v; else c.events.push({ ...m, at: Date.now() });
    if (c.events.length > 4000) { c.events.splice(0, 500); const i = c.events.findIndex((x) => x.t === "user"); if (i > 0) c.events.splice(0, i); }
    this.later();
  }
  // Outra janela do Venom está trabalhando nesta conversa agora? Vale o que está no disco.
  elsewhere() { if (!this.cur) return false; const x = read(path.join(this.dir, "lista.json"), []).find((c) => c.id === this.cur.id)?.run; return !!x && x.pid !== process.pid && alive(x.pid); }
  peek() { return this.cur && read(this.file(this.cur.id), null); }
  // Traz do disco o que a outra janela escreveu.
  fresh() { const c = this.cur && read(this.file(this.cur.id), null); if (c) { this.behind = false; this.cur = c; this.points = read(this.file(c.id, "pontos"), []); } return c; }
  // Marca o pedido em andamento já no disco. Se o Venom fechar no meio, a marca fica e dá para continuar.
  started(v) { if (!this.cur) return; this.cur.run = { v: String(v), pid: process.pid, at: Date.now() }; this.save(true); }
  ended() { if (this.cur?.run) { delete this.cur.run; this.save(true); } }
  later() { this.timer ??= setTimeout(() => this.save(), 1200); }
  // O disco tem algo mais novo do que esta janela conhece? Aí a outra janela trabalhou nesta conversa, e gravar por cima apagaria o que ela fez.
  outdated() { const c = this.cur; if (!c) return false; const x = read(path.join(this.dir, "lista.json"), []).find((y) => y.id === c.id); return !!x && ((x.rev || 0) > (c.rev || 0) || (!x.rev && x.at > c.at)); }
  save(still) {
    clearTimeout(this.timer); this.timer = null; const c = this.cur; if (!c?.events.length || this.elsewhere()) return; if (this.outdated() && c.run?.pid !== process.pid) return void (this.behind = true); c.rev = (c.rev || 0) + 1; if (!still) c.at = Date.now();
    try { write(this.file(c.id), c); const l = read(path.join(this.dir, "lista.json"), []).filter((x) => x.id !== c.id); l.push({ id: c.id, title: c.title, at: c.at, rev: c.rev, ...(c.run ? { run: { pid: c.run.pid } } : {}) }); write(path.join(this.dir, "lista.json"), l); } catch {}
  }
  open(id) { this.save(); const c = read(this.file(id), null); if (!c) throw new Error("Não consegui abrir esta conversa."); this.cur = c; this.points = read(this.file(id, "pontos"), []); return c; }
  close() { this.save(); this.cur = null; this.points = []; }
  forget(id) { const l = read(path.join(this.dir, "lista.json"), []); write(path.join(this.dir, "lista.json"), l.filter((x) => x.id !== id)); if (this.cur?.id === id) { clearTimeout(this.timer); this.timer = null; this.cur = null; this.points = []; } return [this.file(id), this.file(id, "pontos")].filter((f) => fs.existsSync(f)); }
  // Ponto de restauração do pedido `turn`: como cada arquivo estava antes e como ficou.
  point(turn, changes) {
    if (!this.cur || !changes.length) return false; let p = this.points.find((x) => x.turn === turn); if (!p) this.points.push((p = { turn, files: [] }));
    for (const c of changes) { const f = p.files.find((x) => x.file === c.file); if (f) f.now = c.now; else p.files.push({ file: c.file, old: c.isNew ? null : c.old, now: c.now }); }
    try { write(this.file(this.cur.id, "pontos"), this.points); } catch {} return true;
  }
  // O que fazer para voltar a antes do pedido `turn`. `moved` são os que mudaram por fora desde então.
  plan(turn) {
    const i = this.points.findIndex((x) => x.turn === turn); if (i < 0) return null; const m = new Map();
    for (const p of this.points.slice(i)) for (const f of p.files) { const x = m.get(f.file); if (x) x.now = f.now; else m.set(f.file, { ...f }); }
    const out = []; for (const x of m.values()) { let disk = null; try { disk = fs.readFileSync(x.file, "utf8"); } catch {} if (disk === x.old) continue; out.push({ ...x, disk, moved: disk !== x.now }); } return out;
  }
}
module.exports = { Store, cut };
