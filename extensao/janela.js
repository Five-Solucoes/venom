"use strict";
// A tela de agentes fica em uma janela só. Outra janela que peça a tela chama a que já existe, em vez de abrir uma segunda.
const fs = require("node:fs"), path = require("node:path");
const read = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const put = (f, v) => { const t = `${f}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(v)); fs.renameSync(t, f); };
class Only {
  constructor(dir, { every = 400, wait = 4000 } = {}) { this.lock = path.join(dir, "janela.json"); this.bell = path.join(dir, "janela-chamada.json"); this.ack = path.join(dir, "janela-resposta.json"); this.every = every; this.wait = wait; fs.mkdirSync(dir, { recursive: true }); }
  // Outra janela, ainda aberta, que está com a tela.
  owner() { const o = read(this.lock); return o && o.pid !== process.pid && alive(o.pid) ? o : null; }
  mine() { return read(this.lock)?.pid === process.pid; }
  // Fica com a tela. Se duas janelas tentarem juntas, só uma consegue.
  take(answer) {
    for (let i = 0; i < 3 && !this.mine(); i++) { if (this.owner()) return false; try { fs.rmSync(this.lock, { force: true }); fs.writeFileSync(this.lock, JSON.stringify({ pid: process.pid, at: Date.now() }), { flag: "wx" }); } catch {} }
    if (!this.mine()) return false; this.answer = answer; let last = read(this.bell)?.id; clearInterval(this.k);
    // Confirma antes de atender: trazer a janela para a frente pode demorar.
    this.k = setInterval(() => { const b = read(this.bell); if (!b || b.id === last) return; last = b.id; if (b.to !== process.pid || Date.now() - b.at > 15000) return; try { put(this.ack, { id: b.id }); } catch {} Promise.resolve().then(() => this.answer?.(b.v)).catch(() => {}); }, this.every); this.k.unref?.(); return true;
  }
  drop() { clearInterval(this.k); this.k = null; if (this.mine()) try { fs.rmSync(this.lock, { force: true }); } catch {} }
  // Chama a janela que está com a tela. Devolve false se ela não responder.
  async ring(v) {
    const o = this.owner(); if (!o) return false; const id = `${process.pid}-${Date.now()}`; try { put(this.bell, { id, to: o.pid, at: Date.now(), v }); } catch { return false; }
    for (const end = Date.now() + this.wait; Date.now() < end; ) { await new Promise((ok) => setTimeout(ok, 100)); if (read(this.ack)?.id === id) return true; } return false;
  }
}
module.exports = { Only };
