"use strict";
// Automações: pedidos com hora marcada. Rodam com o Venom aberto, uma vez por horário, mesmo com várias janelas.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const LATE = 60 * 60000;
// Horário de hoje que já chegou e ainda não rodou. Passou de uma hora, fica para a próxima.
function due(a, now = Date.now()) {
  if (!a.on || !/^([01]\d|2[0-3]):[0-5]\d$/.test(a.time)) return 0; const d = new Date(now); if (!a.days.includes(d.getDay())) return 0; const [h, m] = a.time.split(":").map(Number), at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime();
  return now >= at && now - at < LATE && (a.last || 0) < at && (a.since || 0) <= at ? at : 0;
}
class Automacoes {
  constructor(h) { Object.assign(this, h); this.running = new Set(); this.wait = new Map(); }
  list() { return this.ctx.globalState.get("automacoes") || []; }
  async save(l) { await this.ctx.globalState.update("automacoes", l); this.changed(); }
  async patch(id, x) { await this.save(this.list().map((a) => (a.id === id ? { ...a, ...x } : a))); }
  async put(x) {
    // Aceita 9, 9h, 9:5 e 0930. Sempre em 24 horas.
    const tm = /^\s*(\d{1,2})(?:\s*[:hH.]?\s*(\d{0,2}))?\s*$/.exec(String(x.time || "")), time = tm ? tm[1].padStart(2, "0") + ":" + (tm[2] || "0").padStart(2, "0") : "";
    const text = String(x.text || "").trim().slice(0, 8000), name = String(x.name || "").trim().slice(0, 60) || text.replace(/\s+/g, " ").slice(0, 40), days = [...new Set((x.days || []).map(Number))].filter((d) => d >= 0 && d <= 6).sort();
    if (!text) throw new Error("Escreva o que o agente deve fazer."); if (!days.length) throw new Error("Escolha pelo menos um dia."); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Escreva a hora assim: 09:00."); if (!this.projects().some((p) => p.root === x.root)) throw new Error("Escolha um projeto.");
    const l = this.list(), old = l.find((a) => a.id === x.id), a = { ...old, id: old?.id || crypto.randomBytes(6).toString("hex"), name, text, root: x.root, days, time, edit: !!x.edit, on: old?.on ?? true, since: Date.now() }; await this.save(old ? l.map((y) => (y.id === a.id ? a : y)) : [...l, a]);
  }
  drop(id) { return this.save(this.list().filter((a) => a.id !== id)); }
  start() { const k = setInterval(() => this.tick().catch((e) => this.log("automação: " + e.message)), 30000); this.ctx.subscriptions.push({ dispose: () => clearInterval(k) }); }
  // Cada janela tenta criar o mesmo arquivo; só a primeira consegue e roda.
  claim(id, at) { const d = path.join(this.ctx.globalStorageUri.fsPath, "automacoes"); fs.mkdirSync(d, { recursive: true }); try { fs.writeFileSync(path.join(d, `${id}-${at}`), "", { flag: "wx" }); } catch (e) { if (e.code === "EEXIST") return false; throw e; } for (const f of fs.readdirSync(d)) if (Date.now() - Number(f.split("-")[1]) > 7 * 864e5) try { fs.unlinkSync(path.join(d, f)); } catch {} return true; }
  async tick(now = Date.now()) { for (const a of this.list()) { const at = due(a, now); if (!at || this.running.has(a.id) || this.full()) continue; if (this.claim(a.id, at)) this.go(a).catch((e) => this.log("automação: " + e.message)); } }
  async go(a) {
    if (this.running.has(a.id)) return; this.running.add(a.id); await this.patch(a.id, { last: Date.now(), result: "Trabalhando…", bad: false });
    try { const r = await this.run(a); await this.patch(a.id, { result: r.failed ? "Não terminou. Abra a conversa para ver." : r.stopped ? "Parada por você." : "Terminou.", bad: !!r.failed, chat: r.chat }); this.told(a, r); }
    catch (e) { await this.patch(a.id, { result: e.message, bad: true }); this.told(a, { error: e.message }); } finally { this.running.delete(a.id); this.changed(); }
  }
  view() { return { list: this.list().map((a) => ({ ...a, busy: this.running.has(a.id), where: path.basename(a.root) })), projects: this.projects() }; }
}
module.exports = { Automacoes, due };
