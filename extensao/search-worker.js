"use strict";
// Processo da busca: lê o projeto, guarda o significado de cada pedaço e responde às perguntas. Fecha depois de 15 minutos parado.
const fs = require("node:fs"), path = require("node:path"), os = require("node:os"), crypto = require("node:crypto"), { walk, words, TEXT } = require("./project.js"), [, , bin, dir] = process.argv;
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n"), NO = /(\.min\.|package-lock|composer\.lock|yarn\.lock|pnpm-lock|\.map$|\.d\.ts$|(^|\/)(lang|locales?|i18n)\/|\.svg$)/i, H = 384, MAX = 256;
let idle; const rest = () => { clearTimeout(idle); idle = setTimeout(() => process.exit(0), 900000); };
// Pedaços de até uns 900 caracteres, cortados de preferência em linha vazia ou no começo de um bloco.
function chunks(text) {
  const L = text.split(/\r?\n/), o = []; let from = 0, n = 0; const cut = (to) => { const t = L.slice(from, to).join("\n"); if (t.trim().length > 20) o.push({ line: from + 1, end: to, text: t }); from = to; n = 0; };
  for (let i = 0; i < L.length; i++) { const x = L[i].length + 1; if (n && n + x > 900) { let k = i; for (let j = i; j > from + 4 && j > i - 14; j--) if (!L[j - 1].trim() || /^\s{0,4}(export |async |public |private |protected |static |function |class |def |func |const \w+ = (async )?\(|@|<template|<script|\/\*\*)/.test(L[j])) { k = j; break; } cut(k); for (let j = from; j < i; j++) n += L[j].length + 1; } n += x; } cut(L.length); return o;
}
let mod; const load = () => (mod ??= (async () => {
  const at = path.join(bin, "node_modules"), ort = require(path.join(at, "onnxruntime-node")), { Tokenizer } = require(path.join(at, "@huggingface", "tokenizers", "dist", "tokenizers.cjs")), tk = new Tokenizer(JSON.parse(fs.readFileSync(path.join(dir, "tokenizer.json"), "utf8")), {});
  const s = await ort.InferenceSession.create(path.join(dir, "model.onnx"), { intraOpNumThreads: Math.max(1, Math.min(4, os.cpus().length >> 1)), interOpNumThreads: 1 });
  return async (list) => {
    const e = list.map((x) => { const i = tk.encode(x).ids; return i.length > MAX ? [...i.slice(0, MAX - 1), i.at(-1)] : i; }), L = Math.max(...e.map((x) => x.length)), B = e.length, a = new BigInt64Array(B * L).fill(1n), m = new BigInt64Array(B * L), f = { input_ids: null }; e.forEach((x, i) => x.forEach((v, j) => { a[i * L + j] = BigInt(v); m[i * L + j] = 1n; }));
    f.input_ids = new ort.Tensor("int64", a, [B, L]); if (s.inputNames.includes("attention_mask")) f.attention_mask = new ort.Tensor("int64", m, [B, L]); if (s.inputNames.includes("token_type_ids")) f.token_type_ids = new ort.Tensor("int64", new BigInt64Array(B * L), [B, L]);
    const r = (await s.run(f))[s.outputNames[0]].data; return e.map((x, i) => { const v = new Float32Array(H); for (let j = 0; j < x.length; j++) for (let k = 0; k < H; k++) v[k] += r[(i * L + j) * H + k]; let n = 0; for (const z of v) n += z * z; n = Math.sqrt(n) || 1; const q = new Int8Array(H); for (let k = 0; k < H; k++) q[k] = Math.max(-127, Math.min(127, Math.round((v[k] / n) * 512))); return q; }); // guarda em 1 byte por número
  };
})());
class Project {
  constructor(root) { this.root = root; this.files = new Map(); this.cache = new Map(); this.f = path.join(dir, crypto.createHash("sha1").update(root.toLowerCase()).digest("hex").slice(0, 16) + ".idx"); this.read(); }
  // Do disco voltam só os vetores, pelo código do texto de cada pedaço. O texto do projeto não é guardado.
  read() { try { const b = fs.readFileSync(this.f), n = b.readUInt32LE(4); if (b.toString("latin1", 0, 4) !== "VNB1" || b.length !== 8 + n * (20 + H)) return; for (let i = 0; i < n; i++) { const o = 8 + i * (20 + H); this.cache.set(b.toString("latin1", o, o + 20), new Int8Array(b.subarray(o + 20, o + 20 + H))); } } catch {} }
  save() { const live = new Set(); for (const d of this.files.values()) for (const c of d.c) if (this.cache.has(c.h)) live.add(c.h); const b = Buffer.alloc(8 + live.size * (20 + H)); b.write("VNB1", "latin1"); b.writeUInt32LE(live.size, 4); let o = 8; for (const h of live) { b.write(h, o, "latin1"); Buffer.from(this.cache.get(h).buffer, this.cache.get(h).byteOffset, H).copy(b, o + 20); o += 20 + H; } for (const h of this.cache.keys()) if (!live.has(h)) this.cache.delete(h); try { fs.writeFileSync(this.f + ".novo", b); fs.renameSync(this.f + ".novo", this.f); } catch {} }
  async scan() {
    const list = (await walk(this.root, 12000)).filter((f) => TEXT.test(f) && !NO.test(f)), live = new Set(list); for (const f of this.files.keys()) if (!live.has(f)) this.files.delete(f);
    for (const f of list) {
      const st = await fs.promises.stat(path.join(this.root, f)).catch(() => null); if (!st || st.size > 300000) { this.files.delete(f); continue; } const old = this.files.get(f); if (old?.m === st.mtimeMs) continue;
      const t = await fs.promises.readFile(path.join(this.root, f), "utf8").catch(() => ""), name = words(f); if (t.includes("\0")) continue;
      this.files.set(f, { m: st.mtimeMs, c: chunks(t).slice(0, 400).map((c) => { const w = words(c.text), tf = new Map(); for (const x of w) tf.set(x, (tf.get(x) || 0) + 1); return { f, line: c.line, end: c.end, tf, len: w.length, name, h: crypto.createHash("sha1").update(f + "\n" + c.text).digest("latin1"), low: /\.(md|json|ya?ml|css|scss|sql|xml)$/i.test(f) }; }) });
    }
  }
  all() { return [...this.files.values()].flatMap((d) => d.c); }
  async text(c) { return (await fs.promises.readFile(path.join(this.root, c.f), "utf8").catch(() => "")).split(/\r?\n/).slice(c.line - 1, c.end).join("\n"); }
  todo() { return this.all().filter((c) => !this.cache.has(c.h)).sort((a, b) => a.low - b.low || a.len - b.len); }
  // Calcula o que falta, em grupos pequenos. Uma pergunta que chegar passa na frente.
  fill() {
    return (this.filling ??= (async () => {
      const t0 = Date.now(); let total = this.all().length, left = this.todo(), n = 0, told = 0; const tell = (x = {}) => out({ t: "st", root: this.root, done: total - left.length + n, total, ...x }); tell(); if (!left.length) return; const embed = await load();
      for (let i = 0; i < left.length; i += 8) { while (this.asking) await new Promise((ok) => setTimeout(ok, 30)); rest(); const g = left.slice(i, i + 8), v = await embed(await Promise.all(g.map(async (c) => `passage: ${c.f}\n${await this.text(c)}`))); g.forEach((c, k) => this.cache.set(c.h, v[k])); n += g.length; if (Date.now() - told > 2000) { told = Date.now(); tell(); } if (n % 800 === 0) this.save(); await new Promise((ok) => setImmediate(ok)); }
      this.save(); tell({ log: `${n} pedaços em ${Math.round((Date.now() - t0) / 1000)} s` });
    })().finally(() => (this.filling = null)));
  }
  async find(q, n) {
    const t0 = Date.now(); this.asking = true;
    try {
      await this.scan(); const all = this.all(), N = all.length; if (!N) return { hits: [], all: true, ms: 0 }; const ws = [...new Set(words(q))], df = new Map(); let avg = 0; for (const c of all) { avg += c.len; for (const w of ws) if (c.tf.has(w) || c.name.includes(w)) df.set(w, (df.get(w) || 0) + 1); } avg = avg / N || 1;
      const lex = []; for (const c of all) { let s = 0; for (const w of ws) { const k = df.get(w); if (!k) continue; const t = c.tf.get(w) || 0; s += Math.log(1 + (N - k + 0.5) / (k + 0.5)) * ((t * 2.2) / (t + 1.2 * (0.25 + 0.75 * (c.len / avg))) + (c.name.includes(w) ? 0.8 : 0)); } if (s > 0) lex.push([c.low ? s * 0.6 : s, c]); } lex.sort((a, b) => b[0] - a[0]);
      const sem = []; let known = 0; try { const [v] = await (await load())([`query: ${q}`]); for (const c of all) { const x = this.cache.get(c.h); if (!x) continue; known++; let s = 0; for (let k = 0; k < H; k++) s += x[k] * v[k]; sem.push([c.low ? s * 0.96 : s, c]); } sem.sort((a, b) => b[0] - a[0]); } catch (e) { out({ t: "st", root: this.root, done: 0, total: N, bad: e.message, log: "modelo não abriu: " + e.message.slice(0, 200) }); }
      // Soma das duas listas pela posição. Significado pesa um pouco mais.
      const sc = new Map(), add = (l, w) => l.slice(0, 60).forEach(([, c], i) => sc.set(c, (sc.get(c) || 0) + w / (12 + i))); add(sem, 1.2); add(lex, 1); const top = [...sc].sort((a, b) => b[1] - a[1]), per = new Map(), hits = [];
      for (const [c] of top) { if ((per.get(c.f) || 0) >= 2) continue; per.set(c.f, (per.get(c.f) || 0) + 1); hits.push({ file: c.f, line: c.line, end: c.end, text: (await this.text(c)).slice(0, 1200) }); if (hits.length >= n) break; } return { hits, all: known === N, ms: Date.now() - t0 };
    } finally { this.asking = false; }
  }
}
if (require.main === module) {
  const open = new Map(), get = (r) => { if (!open.has(r)) open.set(r, new Project(r)); return open.get(r); }; rest();
  require("node:readline").createInterface({ input: process.stdin }).on("line", async (l) => { const m = JSON.parse(l); rest(); try { const p = get(m.root); if (m.t === "open") { await p.scan(); out({ id: m.id }); await p.fill(); } else { out({ id: m.id, ...(await p.find(m.q, m.n)) }); if (p.todo().length) await p.fill(); } } catch (e) { out({ id: m.id, error: e.message }); } }).on("close", () => process.exit(0));
}
module.exports = { chunks };
