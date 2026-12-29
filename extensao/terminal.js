"use strict";
// Terminais que o agente abre: aparecem no painel do editor, e o agente lê a saída e pode parar.
const vscode = require("vscode"), cp = require("node:child_process"), http = require("node:http");
const clean = (s) => s.replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, "").replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").replace(/\x1b[@-Z\\-_]/g, "").replace(/[^\n]*\r(?!\n)/g, "").replace(/\r/g, "");
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
class Terminals {
  constructor(changed) { this.all = new Map(); this.n = 0; this.changed = changed; }
  list() { return [...this.all.values()].map((t) => ({ id: t.id, command: t.command, on: t.on, code: t.code, url: t.ports.size ? `http://localhost:${[...t.ports][0]}` : "" })); }
  get(id) { const all = [...this.all.values()], live = all.filter((x) => x.on), n = /\d+/.exec(String(id ?? ""))?.[0]; const t = (id && (this.all.get(String(id)) || all.find((x) => x.command === String(id)) || this.all.get(n))) || (!id || live.length === 1 ? live.at(-1) || all.at(-1) : null); if (!t) throw new Error(`O terminal "${String(id).slice(0, 60)}" não está aberto. ${this.open()}`); return t; }
  // Diz o que está aberto junto com o erro, para o agente não gastar outra chamada perguntando.
  open() { const l = [...this.all.values()].map((t) => `${t.id}: ${t.command} (${this.status(t)})`); return l.length ? `Abertos agora:\n${l.join("\n")}` : "Nenhum está aberto: o Venom foi reaberto ou ele já fechou. Use start para abrir de novo."; }
  async start(command, cwd) {
    const live = [...this.all.values()].filter((t) => t.on); const same = live.find((t) => t.command === command); if (same) return `Já está rodando no terminal ${same.id}. Para recarregar o código, use stop e depois start.\n${this.tail(same, 1500)}`;
    if (live.length >= 4) throw new Error("Já existem 4 terminais rodando. Pare um antes.");
    for (const x of [...this.all.values()]) if (!x.on && x.command === command) x.term?.dispose(); // sobra da vez anterior
    const t = { id: String(++this.n), command, on: true, code: null, text: "", seen: 0, last: Date.now(), ports: new Set() }, out = new vscode.EventEmitter(), end = new vscode.EventEmitter();
    const env = { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" }; for (const k of Object.keys(env)) if (/^(ELECTRON_|VSCODE_)|^NODE_OPTIONS$/.test(k)) delete env[k];
    const child = cp.spawn(command, { cwd, env, shell: true, windowsHide: true, detached: process.platform !== "win32" }); t.child = child;
    const eat = (d) => { t.last = Date.now(); const s = String(d); t.text += clean(s); if (t.text.length > 200000) { const cut = t.text.length - 120000; t.text = t.text.slice(cut); t.seen = Math.max(0, t.seen - cut); } for (const m of t.text.slice(-4000).matchAll(/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})\b/g)) if (!t.ports.has(m[1]) && +m[1] < 65536) { t.ports.add(m[1]); this.changed(); } out.fire(s.replace(/\r?\n/g, "\r\n")); };
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8"); child.stdout.on("data", eat); child.stderr.on("data", eat); child.stdin.on("error", () => {});
    const done = (code) => { if (!t.on) return; t.on = false; t.code = code; out.fire(t.stopped ? "\r\n[parado]\r\n" : `\r\n[encerrado${code === null ? "" : ", código " + code}]\r\n`); this.changed(); }; child.on("error", (e) => { eat(e.message + "\n"); done(1); }); child.on("close", done);
    const pty = { onDidWrite: out.event, onDidClose: end.event, open: () => out.fire(`> ${command}\r\n${t.text.replace(/\n/g, "\r\n")}`), close: () => { this.kill(t); this.all.delete(t.id); this.changed(); }, handleInput: (d) => { if (d === "\x03") return void this.kill(t); if (t.on) { const s = d.replace(/\r/g, "\n"); child.stdin.write(s); out.fire(s.replace(/\n/g, "\r\n")); } } };
    t.term = vscode.window.createTerminal({ name: "Venom: " + command.slice(0, 30), pty }); this.all.set(t.id, t); if (!this.quiet?.()) t.term.show(true); this.changed(); // na tela de agentes o painel não abre por cima do chat: fica na aba Terminais
    // Espera o programa assentar: 1,5 s sem escrever nada, ou fechar.
    for (let i = 0; i < 40 && t.on && !(t.text && Date.now() - t.last > 1500); i++) await wait(250);
    return `Terminal ${t.id}: ${this.status(t)}\n${this.tail(t, 6000)}`;
  }
  status(t) { return t.on ? `rodando${t.ports.size ? ` em http://localhost:${[...t.ports].join(", ")}` : ""}` : t.stopped ? "parado" : `encerrado${t.code === null ? "" : `, código ${t.code}`}`; }
  tail(t, n) { t.seen = t.text.length; return t.text.slice(-n) || "(sem saída)"; }
  async read(id, secs) { const t = this.get(id), end = Date.now() + Math.min(Math.max(Number(secs) || 0, 0), 30) * 1000; while (t.on && t.text.length === t.seen && Date.now() < end) await wait(250); const s = t.text.slice(t.seen).slice(-8000); t.seen = t.text.length; return `Terminal ${t.id}: ${this.status(t)}\n${s || "(nada novo desde a última leitura)"}`; }
  async stop(id) { const t = this.get(id); if (!t.on) return `Terminal ${t.id} já estava encerrado.`; await this.kill(t); for (let i = 0; i < 20 && t.on; i++) await wait(150); return t.on ? `O terminal ${t.id} não fechou.` : `Terminal ${t.id} encerrado.`; }
  // Encerra o programa e os que ele abriu. Só mexe em processos que o próprio Venom iniciou.
  kill(t) { return new Promise((ok) => { if (!t.on) return ok(); t.stopped = true; if (process.platform === "win32") cp.execFile("taskkill", ["/pid", String(t.child.pid), "/T", "/F"], { windowsHide: true }, () => ok()); else { try { process.kill(-t.child.pid, "SIGTERM"); } catch {} const k = setTimeout(() => { if (t.on) try { process.kill(-t.child.pid, "SIGKILL"); } catch {} }, 2000); k.unref?.(); ok(); } }); }
  // Pedido HTTP só para portas que um terminal do agente anunciou.
  http(method, url, body, extra = {}) {
    const more = {}; for (const [k, v] of Object.entries(extra || {})) if (/^[\w-]{1,60}$/.test(k) && !/^(host|content-length|transfer-encoding|connection)$/i.test(k) && /^[\t\x20-\x7e]*$/.test(String(v))) more[k.toLowerCase()] = String(v);
    const u = new URL(url), live = [...this.all.values()].filter((t) => t.on), okPort = live.some((t) => t.ports.has(u.port || "80"));
    if (u.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) || !okPort) throw new Error(`Só posso acessar um servidor local que esteja rodando em um terminal aberto por você com start. ${this.open()}`);
    const one = (host) => new Promise((ok, no) => { const r = http.request({ host, port: u.port || 80, path: u.pathname + u.search, method, headers: { host: u.host, ...(body ? { "content-type": /^\s*[[{]/.test(body) ? "application/json" : "text/plain", "content-length": Buffer.byteLength(body) } : {}), ...more }, timeout: 15000 }, (res) => { let s = ""; res.setEncoding("utf8"); res.on("data", (d) => { if (s.length < 40000) s += d; }); res.on("end", () => ok(`${res.statusCode} ${res.statusMessage}\ncontent-type: ${res.headers["content-type"] || "-"}${res.headers.location ? "\nlocation: " + res.headers.location : ""}${res.headers["set-cookie"] ? "\nset-cookie: " + res.headers["set-cookie"].join("; ") : ""}\n\n${s.slice(0, 8000)}`)); }); r.on("timeout", () => r.destroy(new Error("sem resposta em 15 s"))); r.on("error", no); r.end(body || undefined); });
    return one("127.0.0.1").catch((e) => (e.code === "ECONNREFUSED" ? one("::1") : Promise.reject(e))).catch((e) => { throw new Error(`O servidor não respondeu: ${e.code || e.message}`); });
  }
  async run(p, cwd) {
    try {
      const a = p.action; if (a === "start") return await this.start(String(p.command || "").trim(), cwd); if (a === "read") return await this.read(p.id, p.seconds); if (a === "stop") return await this.stop(p.id); if (a === "http") return await this.http(String(p.method || "GET").toUpperCase(), String(p.url), p.body && String(p.body), p.headers);
      return this.list().map((t) => `${t.id}: ${t.command} (${t.on ? "rodando" : "encerrado"})`).join("\n") || "Nenhum terminal aberto.";
    } catch (e) { return "ERRO: " + e.message; }
  }
  dispose() { for (const t of this.all.values()) this.kill(t); }
}
module.exports = { Terminals, clean };
