"use strict";
// Prova do agente: tarefas fixas em projetos de mentira, conferidas por um teste que o agente não vê. Serve para comparar versões e modelos.
const vscode = require("vscode"), fs = require("node:fs"), path = require("node:path"), os = require("node:os"), cp = require("node:child_process");
const list = () => JSON.parse(fs.readFileSync(path.join(__dirname, "provas.json"), "utf8"));
const put = (root, files) => { for (const [f, t] of Object.entries(files)) { const x = path.join(root, f); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.writeFileSync(x, t); } };
const snap = (root) => { const o = {}, go = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) e.name === "node_modules" || go(f); else o[path.relative(root, f).replace(/\\/g, "/")] = fs.readFileSync(f, "utf8"); } }; go(root); return o; };
// Roda a conferência fora da pasta do projeto, com um prazo. Devolve "" quando passou.
function check(p, root, answer, node) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "venom-confere-")), f = path.join(dir, "confere.cjs"), before = path.join(dir, "antes.json"); fs.writeFileSync(before, JSON.stringify(p.files)); fs.writeFileSync(f, `const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{execFileSync}=require("node:child_process"),R=${JSON.stringify(root)},antes=JSON.parse(fs.readFileSync(${JSON.stringify(before)},"utf8")),resposta=${JSON.stringify(answer || "")},ler=(x)=>fs.readFileSync(path.join(R,x),"utf8"),usa=(x)=>require(path.join(R,x)),igual=(x)=>assert.equal(ler(x),antes[x],x+" mudou");(async()=>{${p.check}\n})().then(()=>process.exit(0),(e)=>{console.error(String(e.message||e).slice(0,400));process.exit(1)});`);
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS; const r = cp.spawnSync(node, [f], { cwd: root, encoding: "utf8", timeout: 30000, windowsHide: true, env }); fs.rmSync(dir, { recursive: true, force: true }); return r.status === 0 ? "" : (r.stderr || r.error?.message || "passou do tempo").trim().split("\n")[0].slice(0, 300);
}
async function run(h) {
  const all = list(); if (h.cfg().get("approval") !== "agent") throw new Error("A prova precisa do modo Agente. Mude em Configurações > Aprovação."); const to = await h.firms(); if (!to.length) throw new Error("Conecte uma nuvem primeiro.");
  const a = await vscode.window.showInformationMessage(`Rodar a prova com ${all.length} tarefas?`, { modal: true, detail: `O agente resolve ${all.length} projetos pequenos de mentira, um por vez, e um teste confere. Leva uns 10 minutos e gasta a cota de: ${to.join(", ")}. Seus projetos não entram.` }, "Rodar"); if (!a) return;
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "venom-prova-")), rows = [], { node } = h.findPi(), t0 = Date.now();
  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Prova do agente", cancellable: true }, async (bar, tk) => {
    for (const [i, p] of all.entries()) {
      if (tk.isCancellationRequested) break; bar.report({ message: `${i + 1} de ${all.length}: ${p.title}`, increment: i ? 100 / all.length : 0 }); const root = path.join(base, p.id); put(root, p.files); const c = h.make(root), t = Date.now(); let r = {}, u, asked = 0, steps = 0; c.store = null; await c.ctx.workspaceState.update("cloudAlways", to);
      c.post = (m) => { if (m.t === "approve") { asked++; setTimeout(() => c.agent.answer(m.id, false)); } else if (m.t === "questions") setTimeout(() => c.agent.asked?.ok(m.v.map((q) => q.options[0]))); else if (m.t === "tool") steps++; };
      const stop = tk.onCancellationRequested(() => c.agent.stop()), k = setTimeout(() => { r.late = true; c.agent.stop(); }, 300000); c.usage.begin("Prova: " + p.title);
      try { r = { ...(await c.run(() => c.agent.task(p.ask))), late: r.late }; } catch (e) { r = { error: e.message }; } finally { clearTimeout(k); stop.dispose(); u = c.usage.end("prova"); } if (tk.isCancellationRequested) break;
      const why = r.late ? "passou de 5 minutos" : r.error && !snap(root) ? r.error : check(p, root, c.agent.lastText, node); rows.push({ id: p.id, title: p.title, ok: !why, why: why || "", ms: Date.now() - t, tokens: (u?.rows || []).reduce((n, x) => n + x.i + x.o, 0), model: (u?.rows || []).map((x) => x.name).join(", "), steps, asked }); h.log(`prova ${p.id}: ${why || "passou"}`); c.agent.kill(); await c.ctx.workspaceState.update("cloudAlways", undefined);
    }
  });
  if (!rows.length) return; const f = path.join(h.ctx.globalStorageUri.fsPath, "provas.jsonl"), one = { at: Date.now(), v: require("./package.json").version, ms: Date.now() - t0, rows }; let old = []; try { old = fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)); } catch {} fs.appendFileSync(f, JSON.stringify(one) + "\n"); setTimeout(() => { try { fs.rmSync(base, { recursive: true, force: true }); } catch {} }, 4000);
  const d = await vscode.workspace.openTextDocument({ language: "markdown", content: report(one, old) }); await vscode.window.showTextDocument(d, { preview: true }); return one;
}
const min = (ms) => `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`, num = (n) => (n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n));
function report(x, old) {
  const ok = x.rows.filter((r) => r.ok).length; return [`# Prova do agente: ${ok} de ${x.rows.length}`, "", `Venom ${x.v}, ${new Date(x.at).toLocaleString("pt-BR")}. Tempo: ${min(x.ms)}. Tokens: ${num(x.rows.reduce((n, r) => n + r.tokens, 0))}.`, "", "| Tarefa | Resultado | Tempo | Tokens | Modelo |", "|---|---|---|---|---|", ...x.rows.map((r) => `| ${r.title} | ${r.ok ? "Passou" : "Falhou: " + r.why.replace(/\|/g, "/")} | ${min(r.ms)} | ${num(r.tokens)} | ${r.model || "-"} |`), ...(old.length ? ["", "## Provas anteriores", "", "| Data | Versão | Acertos | Tempo |", "|---|---|---|---|", ...old.slice(-10).reverse().map((o) => `| ${new Date(o.at).toLocaleString("pt-BR")} | ${o.v} | ${o.rows.filter((r) => r.ok).length} de ${o.rows.length} | ${min(o.ms)} |`)] : []), ""].join("\n");
}
module.exports = { run, check, list, report, put };
