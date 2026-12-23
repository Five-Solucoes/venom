"use strict";
// Registro de uso: só números (modelo, tokens, tempo) e o título da tarefa. Nunca o conteúdo.
const fs = require("node:fs"), path = require("node:path");
const others = require("./providers.js");
const nameOf = (m) => (m.startsWith("local/") ? `${m.slice(6)} (no seu PC)` : others.label(m));
// Preço por milhão de tokens (lidos, lidos do cache, escritos) e limite mensal do plano Go de US$ 10, vistos no painel em dez/2026.
// Serve só para estimar frações de 1%: o número oficial é o que o OpenCode informa.
const GO = { "glm-5.3": [1.4, 0.26, 4.4, 200], "glm-5.3-flash": [0.15, 0.03, 0.5, 60], "kimi-k3.2-flash": [0.3, 0.06, 1.2, 15], "hy4-flash": [0.07, 0.014, 0.281, 100] };
const goCost = (r) => { const p = r.m?.startsWith("opencode/") && GO[r.m.slice(9)]; if (!p) return null; const c = Math.min(r.c || 0, r.i); return { usd: ((r.i - c) * p[0] + c * p[1] + r.o * p[2]) / 1e6, month: p[3] }; };
class Usage {
  constructor(dir, changed) { this.f = path.join(dir, "uso.jsonl"); this.changed = changed; this.now = null; }
  begin(title) { this.now = { title: title.replace(/\s+/g, " ").trim().slice(0, 90), at: Date.now(), rows: new Map() }; }
  // Uma linha por pedido. Só acrescenta, então várias janelas podem gravar ao mesmo tempo.
  add(x) {
    const r = { at: Date.now(), m: x.model, i: x.in || 0, c: x.cached || undefined, o: x.out || 0, ms: Math.round(x.ms || 0), ok: x.ok !== false, why: x.why };
    if (this.now) { const t = this.now.rows.get(r.m) || { m: r.m, n: 0, bad: 0, i: 0, o: 0, ms: 0 }; t.n++; if (!r.ok) t.bad++; t.i += r.i; t.o += r.o; t.ms += r.ms; this.now.rows.set(r.m, t); }
    this.write(r); this.changed?.();
  }
  end(project) {
    const t = this.now; this.now = null; if (!t?.rows.size) return null; const rows = [...t.rows.values()].filter((r) => r.i + r.o).map((r) => ({ ...r, name: nameOf(r.m) })), ms = Date.now() - t.at; if (!rows.length) return null;
    this.write({ k: "tarefa", at: Date.now(), title: t.title, ms, project, rows: rows.map(({ name, ...r }) => r) }); this.changed?.(); return { rows, ms };
  }
  write(o) { try { fs.mkdirSync(path.dirname(this.f), { recursive: true }); fs.appendFileSync(this.f, JSON.stringify(o) + "\n"); } catch {} }
  read(days = 31) { const from = Date.now() - days * 864e5; try { return fs.readFileSync(this.f, "utf8").split("\n").flatMap((l) => { try { const x = JSON.parse(l); return x.at >= from ? [x] : []; } catch { return []; } }); } catch { return []; } }
  // Quanto o Venom gastou em cada janela da assinatura, em dólares e em fração da cota.
  goShare(meters) {
    const all = this.read(32), len = { rolling: 5 * 36e5, weekly: 7 * 864e5, monthly: 31 * 864e5 }, part = { rolling: 0.2, weekly: 0.5, monthly: 1 };
    return meters.map((m) => { const from = new Date(m.reset) - len[m.k]; let usd = 0, share = 0; for (const r of all) if (!r.k && r.ok && r.at >= from) { const c = goCost(r); if (c) { usd += c.usd; share += c.usd / (c.month * part[m.k]); } } return { ...m, usd, share: share * 100 }; });
  }
  summary() {
    const all = this.read(), mid = new Date(); mid.setHours(0, 0, 0, 0); const cut = { hoje: +mid, semana: +mid - 6 * 864e5, mes: +mid - 29 * 864e5 }, out = {};
    for (const [k, from] of Object.entries(cut)) {
      const m = new Map(); for (const r of all) { if (r.k || r.at < from) continue; const t = m.get(r.m) || { name: nameOf(r.m), n: 0, bad: 0, i: 0, o: 0, ms: 0 }; if (r.ok) { t.n++; t.i += r.i; t.o += r.o; t.ms += r.ms; } else { t.bad++; t.why = r.why; } m.set(r.m, t); }
      out[k] = [...m.values()].sort((a, b) => b.i + b.o - a.i - a.o);
    }
    const days = []; for (let d = 13; d >= 0; d--) { const a = new Date(mid); a.setDate(a.getDate() - d); const b = new Date(a); b.setDate(b.getDate() + 1); let v = 0; for (const r of all) if (!r.k && r.at >= +a && r.at < +b) v += r.i + r.o; days.push({ day: a.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), v }); }
    return { by: out, days, tasks: all.filter((r) => r.k).slice(-12).reverse().map((t) => ({ title: t.title, project: t.project, at: t.at, ms: t.ms, tokens: t.rows.reduce((n, r) => n + r.i + r.o, 0), n: t.rows.reduce((n, r) => n + r.n, 0), names: t.rows.map((r) => nameOf(r.m)) })) };
  }
}
// Quanto da assinatura Go já foi usado, direto do OpenCode.
async function goMeters(key) {
  const r = await fetch(others.URLS.opencodeInfo + "/usage", { headers: others.head(key), signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(r.status === 403 ? "sem assinatura Go ativa" : r.status === 401 ? "chave recusada" : `erro ${r.status}`);
  const u = (await r.json()).usage || {}; return [["rolling", "5 horas"], ["weekly", "Semana"], ["monthly", "Mês"]].filter(([k]) => u[k]).map(([k, name]) => ({ k, name, percent: Math.max(0, Math.min(100, Number(u[k].percent) || 0)), full: u[k].status === "rate-limited", reset: u[k].resetsAt }));
}
module.exports = { goCost, Usage, goMeters, nameOf };
