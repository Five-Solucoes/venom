"use strict";
// Busca no projeto por significado e por palavras. O modelo roda no PC, em um processo separado, e nada sai dele.
const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process"), os = require("node:os"), crypto = require("node:crypto");
// multilingual-e5-small (MIT), convertido para ONNX. O tamanho e o código conferem o que foi baixado.
const REPO = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/";
const FILES = [{ f: "model.onnx", url: "onnx/model_quantized.onnx", size: 118308185, hash: "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193" }, { f: "tokenizer.json", url: "tokenizer.json", size: 17082730, hash: "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39" }];
const MB = Math.round(FILES.reduce((n, x) => n + x.size, 0) / 1e6);
class Search {
  constructor(h) { Object.assign(this, h); this.dir = path.join(this.ctx.globalStorageUri.fsPath, "busca"); this.n = 0; this.wait = new Map(); this.st = {}; this.get_ = null; }
  get bin() { return path.join(this.appRoot || "", "venom", "busca"); }
  get can() { return fs.existsSync(path.join(this.bin, "node_modules", "onnxruntime-node", "package.json")); }
  get has() { return FILES.every((x) => { try { return fs.statSync(path.join(this.dir, x.f)).size === x.size; } catch { return false; } }); }
  get on() { return this.cfg().get("search") !== false && this.can && this.has; }
  view() { return { can: this.can, has: this.has, on: this.on, mb: MB, get: this.get_, st: this.st[this.last] || null }; }
  async get(tell) {
    if (this.get_ || this.has) return; if (!this.can) throw new Error("Esta instalação não traz a busca. Instale a versão mais nova do Venom."); this.get_ = "Começando o download…"; const all = FILES.reduce((n, x) => n + x.size, 0); let n = 0, last = -1;
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      for (const x of FILES) {
        const to = path.join(this.dir, x.f), part = to + ".parte"; let r; try { r = await fetch(REPO + x.url); } catch { throw new Error("Sem acesso à internet para baixar a busca."); } if (!r.ok) throw new Error(`O download respondeu ${r.status}.`);
        const fd = fs.openSync(part, "w"), h = crypto.createHash("sha256"); try { for await (const c of r.body) { fs.writeSync(fd, c); h.update(c); n += c.length; const p = Math.floor((n / all) * 100); if (p > last) { last = p; this.get_ = `Baixando: ${p}%`; tell(this.get_); } } } catch { throw new Error("O download foi interrompido. Tente de novo."); } finally { fs.closeSync(fd); }
        if (h.digest("hex") !== x.hash) { fs.rmSync(part, { force: true }); throw new Error("O arquivo baixado não confere com o original. Nada foi instalado."); } fs.renameSync(part, to);
      }
    } finally { this.get_ = null; }
  }
  start() {
    if (this.p) return this.p; const { node } = this.findPi(), env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS;
    const p = (this.p = cp.spawn(node, [path.join(this.ctx.extensionPath, "search-worker.js"), this.bin, this.dir], { windowsHide: true, env, stdio: ["pipe", "pipe", "pipe"] })); try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    let buf = "", err = ""; p.stdin.on("error", () => {}); p.stderr.on("data", (d) => (err = (err + d).slice(-400)));
    p.stdout.setEncoding("utf8").on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } if (m.t === "st") { this.st[m.root] = m; this.last = m.root; if (m.log) this.log("busca: " + m.log); this.changed?.(); } else { this.wait.get(m.id)?.(m); this.wait.delete(m.id); } } });
    const end = (e) => { if (this.p !== p) return; this.p = null; for (const f of this.wait.values()) f({ error: e }); this.wait.clear(); }; p.on("error", (e) => end(e.message)); p.on("close", (c) => { if (c && err) this.log("busca fechou: " + err.trim().slice(0, 300)); end("A busca fechou."); }); return p;
  }
  // Começa a ler o projeto em segundo plano, sem esperar.
  open(root) { if (!root || !this.on) return; this.last = root; this.send({ t: "open", root }).catch(() => {}); }
  send(o) { const p = this.start(), id = ++this.n; return new Promise((ok, no) => { this.wait.set(id, (m) => (m.error ? no(new Error(m.error)) : ok(m))); p.stdin.write(JSON.stringify({ ...o, id }) + "\n"); }); }
  async find(root, q, n = 8) { const r = await Promise.race([this.send({ t: "find", root, q: String(q).slice(0, 600), n }), new Promise((_, no) => setTimeout(() => no(new Error("A busca demorou demais.")), 25000))]); this.log(`busca: ${r.hits.length} em ${r.ms} ms${r.all ? "" : ", só por palavras em parte do projeto"}`); return r; }
  dispose() { this.p?.kill(); this.p = null; }
}
module.exports = { Search, FILES, MB };
