"use strict";
// Tela de conexões: provedores da nuvem, modelos do PC e permissões, tudo em um lugar só.
const vscode = require("vscode"), crypto = require("node:crypto"), path = require("node:path");
const { parse } = require("./mcp.js"), { MODELS: VOICES } = require("./voice.js"), cloud = require("./cloud.js"), others = require("./providers.js"), { goMeters } = require("./usage.js");
const P = {
  opencode: { name: "OpenCode Go", kind: "Assinatura", about: "GLM-5.3 e outros, dentro da sua cota mensal.", url: "https://opencode.ai/console", where: "No console, abra API keys e crie uma chave.", note: "Desconta da assinatura. Para nunca pagar além dela, deixe \"Usar saldo\" desligado no painel do OpenCode." },
  gemini: { name: "Google Gemini", kind: "Plano grátis", about: "Modelos Flash, com limite diário.", url: "https://aistudio.google.com/apikey", where: "Entre com sua conta Google e clique em Create API key.", note: "No plano grátis, o Google pode usar o que você envia para melhorar os produtos dele, inclusive com leitura por pessoas. Se o projeto da chave tiver faturamento ativado, o uso pode ser cobrado." },
  zai: { name: "Z.ai", kind: "Grátis", about: "GLM Flash, um pedido por vez. Serve de reserva.", url: "https://z.ai/manage-apikey/apikey-list", where: "Crie a conta e gere uma chave na lista.", note: "Em planos grátis, a empresa pode guardar ou aproveitar o que você envia." },
  openrouter: { name: "OpenRouter", kind: "Grátis", about: "Vários modelos grátis, 50 pedidos por dia. Serve de reserva.", url: "https://openrouter.ai/settings/keys", where: "Clique em Create Key e copie a chave.", note: "Repassa os pedidos a outras empresas, que podem guardar ou aproveitar o que você envia." },
  anthropic: { name: "Anthropic", paid: true, about: "Modelos Claude.", url: "https://platform.claude.com/settings/keys", where: "Crie a conta de desenvolvedor, coloque crédito e gere uma chave.", note: "Cobrado por uso, à parte. A assinatura do Claude (Pro ou Max) não vale aqui." },
  openai: { name: "OpenAI", paid: true, about: "Modelos GPT.", url: "https://platform.openai.com/api-keys", where: "Crie a conta de desenvolvedor, coloque crédito e gere uma chave.", note: "Cobrado por uso, à parte. A assinatura do ChatGPT (Plus ou Pro) não vale aqui." },
  xai: { name: "xAI", paid: true, about: "Modelos Grok.", url: "https://console.x.ai", where: "Crie a conta de desenvolvedor, coloque crédito e gere uma chave.", note: "Cobrado por uso, à parte. A assinatura do Grok ou do Cursor não vale aqui." },
  deepseek: { name: "DeepSeek", paid: true, about: "Modelos DeepSeek.", url: "https://platform.deepseek.com/api_keys", where: "Crie a conta, coloque crédito e gere uma chave.", note: "Cobrado por uso, com crédito comprado antes. Os servidores ficam na China." },
  mistral: { name: "Mistral", paid: true, about: "Modelos Mistral e Devstral.", url: "https://console.mistral.ai/api-keys", where: "Crie a conta e gere uma chave.", note: "Cobrado por uso, conforme o plano da sua conta. Em plano grátis, a empresa pode aproveitar o que você envia." },
  custom: { name: "Outro serviço", paid: true, custom: true, about: "Qualquer serviço no formato da OpenAI: um servidor seu, Groq, Together, LM Studio.", url: "", where: "Cole o endereço da API. Costuma terminar em /v1.", note: "O preço e o uso dos seus dados dependem do serviço que você escolher." },
};
const G = vscode.ConfigurationTarget?.Global;
const rank = (n) => (n === "gemini-flash-latest" ? 0 : /^gemini-[\d.]+-flash$/.test(n) ? 1 : /flash/.test(n) ? 2 : 3);
// Chave de outro provedor colada no cartão errado: avisa antes de mandar para a empresa errada.
const foreign = (id, k) => { const of = /^AIza/.test(k) ? "gemini" : /^sk-or-/.test(k) ? "openrouter" : /^sk-ant-/.test(k) ? "anthropic" : /^sk-proj-/.test(k) ? "openai" : /^xai-/.test(k) ? "xai" : /^gh[pousr]_|^github_pat_/.test(k) ? "o GitHub" : ""; return of && of !== id && id !== "custom" ? P[of]?.name || of : ""; };
class Config {
  constructor(h) { Object.assign(this, h); this.panel = null; }
  say(m) { this.panel?.webview.postMessage(m); }
  async show(focus) {
    if (this.panel) { this.panel.reveal(); this.say({ t: "focus", v: focus }); return this.draw(); }
    const p = (this.panel = vscode.window.createWebviewPanel("venom.config", "Conexões e modelos", vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(this.ctx.extensionUri, "media")] })), w = p.webview, uri = (f) => w.asWebviewUri(vscode.Uri.joinPath(this.ctx.extensionUri, "media", f)), nonce = crypto.randomBytes(16).toString("hex");
    p.iconPath = vscode.Uri.joinPath(this.ctx.extensionUri, "media", "icon.png"); p.onDidDispose(() => (this.panel = null)); this.first = focus; w.onDidReceiveMessage((m) => this.on(m).catch((e) => this.say({ t: "error", id: m.id, v: e.message })));
    w.html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${w.cspSource}; script-src 'nonce-${nonce}'"><link rel="stylesheet" href="${uri("config.css")}"></head><body><main><header><h1>Conexões e modelos</h1><p id="now"></p></header><section><h2>Nuvem</h2><div id="cards"></div></section><section><h2>Outros provedores, pagos por uso</h2><p id="payhint" class="mut"></p><button id="paymore" class="no">Mostrar Anthropic, OpenAI, xAI e outros</button><div id="paid"></div></section><section><h2>No seu PC</h2><div id="local"></div></section><section id="c-mcp"><h2>Ferramentas de fora (MCP)</h2><p class="mut">Ligam o agente a outros serviços. Ele pergunta antes de usar cada ferramenta pela primeira vez.</p><div id="mcp"></div></section><section id="c-voz"><h2>Voz</h2><div id="voz"></div></section><section><h2>Como o agente trabalha</h2><div id="work"></div></section><section id="perm"><h2>Projetos que podem usar a nuvem sem perguntar</h2><div id="projs"></div></section></main><script nonce="${nonce}" src="${uri("config.js")}"></script></body></html>`;
  }
  info(id) { const { name, kind, about, where, note } = P[id]; return { name, kind, about, where, note }; }
  async any() { const conf = this.ctx.globalState.get("providers") || {}, lead = this.leader(this.ctx); for (const id of Object.keys(P)) if ((!P[id].paid || lead === id) && (await this.has(id)) && (id === "gemini" || conf[id]?.length)) return true; return false; }
  async has(id) { return !!(await this.ctx.secrets.get("venom." + id)); }
  async state() {
    const c = this.cfg(), conf = this.ctx.globalState.get("providers") || {}, cards = [];
    for (const id of Object.keys(P)) { const on = (await this.has(id)) && (id === "gemini" ? !!c.get("cloudModel") : !!conf[id]?.length); cards.push({ id, ...P[id], on, list: P[id].paid ? (this.ctx.globalState.get("modelLists") || {})[id] || [] : [], models: !on ? [] : id === "gemini" ? [c.get("cloudModel")] : conf[id] }); }
    const list = this.projects.list().map((x) => ({ root: x.root, name: path.basename(x.root), ok: !!this.scoped(this.ctx, x.root).workspaceState.get("cloudAlways") })).filter((x) => x.ok);
    return { cards, lead: this.leader(this.ctx), customUrl: this.ctx.globalState.get("customCloud")?.url || "", routing: c.get("routing"), approval: c.get("approval"), auto: c.get("autocomplete.mode"), fast: c.get("model"), strong: c.get("strongModel"), complete: c.get("autocomplete.model"), projs: list, tab: c.get("autocomplete.next"), tabs: this.TAB, tabGet: this.tabGet || null, mcp: this.mcp.view(), voz: { can: this.voice.can, kind: this.voice.kind, has: Object.fromEntries(Object.keys(VOICES).map((k) => [k, this.voice.has(k)])), list: Object.entries(VOICES).map(([id, v]) => ({ id, name: v.name, mb: Math.round(v.size / 1e6) })) } };
  }
  async draw() {
    if (!this.panel) return; this.say({ t: "state", v: await this.state() }); if (this.first) { this.say({ t: "focus", v: this.first }); this.first = null; }
    this.ollama("/api/tags").then(async ({ models = [] }) => { const all = []; for (const m of models) { if (m.name.startsWith("venom-")) continue; const s = await this.ollama("/api/show", { model: m.name }).catch(() => null); all.push({ name: m.name, gb: Math.round(m.size / 1e8) / 10, tools: !!s?.capabilities?.includes("tools"), insert: !!s?.capabilities?.includes("insert") || /coder/i.test(m.name) }); } this.say({ t: "ollama", v: all.sort((a, b) => a.gb - b.gb) }); }, (e) => this.say({ t: "ollama", error: e.message }));
    const k = await this.ctx.secrets.get("venom.opencode"); if (k) goMeters(k).then((v) => this.say({ t: "go", v }), () => {});
  }
  // Baixa o modelo da próxima edição pelo Ollama, com o andamento na tela.
  async getTab(id) {
    const model = this.TAB[id]; if (!model || this.tabGet) return; const tell = (v, bad) => { this.tabGet = bad ? null : v; this.say({ t: "tab", v, bad }); }, base = String(this.cfg().get("ollamaUrl")).replace(/\/+$/, "").replace(/\/v1$/, "");
    try {
      const { models = [] } = await this.ollama("/api/tags"); if (!models.some((m) => m.name.toLowerCase() === model.toLowerCase())) {
        tell("Começando o download…"); const r = await fetch(base + "/api/pull", { method: "POST", body: JSON.stringify({ model, stream: true }) }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `O Ollama respondeu ${r.status}.`); let buf = "", ok = false, last = "", got = new Map(); const dec = new TextDecoder();
        for await (const c of r.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const j = JSON.parse(l); if (j.error) throw new Error(j.error); if (j.status === "success") ok = true; if (j.total) { got.set(j.digest, [j.completed || 0, j.total]); const s = [...got.values()].reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]), t = `Baixando: ${Math.floor((s[0] / s[1]) * 100)}% de ${(s[1] / 1e9).toFixed(1).replace(".", ",")} GB`; if (t !== last) tell((last = t)); } } } if (!ok) throw new Error("O download parou antes do fim. Clique de novo para continuar.");
      }
      tell("Testando…"); await this.ollama("/api/generate", { model, prompt: "a", raw: true, stream: false, options: { num_predict: 1, num_ctx: 6144 }, keep_alive: "30m" }); await this.cfg().update("autocomplete.next", model, G); this.tried(); this.tabGet = null; await this.draw();
    } catch (e) { tell(/fetch failed/.test(e.message) ? "Não consegui falar com o Ollama. Ele está aberto?" : e.message, true); }
  }
  // Confere a chave de verdade antes de guardar. Se falhar, a chave antiga continua valendo.
  async connect(id, raw, url) {
    let key = String(raw || "").trim().replace(/^["']|["']$/g, ""); if (!P[id]) return; let where = null;
    if (id === "custom") { let u; try { u = new URL(String(url || "").trim()); } catch { throw new Error("Este endereço não é válido. Exemplo: https://api.exemplo.com/v1"); } const mine = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname); if (u.protocol !== "https:" && !mine) throw new Error("Use um endereço https. Sem isso, a chave passaria aberta pela internet."); if (u.username || u.search || u.hash) throw new Error("Cole só o endereço, sem usuário nem parâmetros."); where = { url: u.origin + u.pathname.replace(/\/(chat\/completions|models)?\/*$/, "") }; if (!key && mine) key = "sem-chave-local"; } if (!key) throw new Error("Não achei uma chave. Copie a chave na página e tente de novo."); if (/\s/.test(key) || key.length < 12 || key.length > 400) throw new Error("O que você colou não parece uma chave. Copie só a chave, sem espaços."); const of = foreign(id, key); if (of) throw new Error(`Esta chave parece ser de outro lugar: ${of}. Conecte no cartão certo.`);
    this.say({ t: "busy", id, v: "Conferindo a chave…" }); const c = this.cfg();
    if (id === "gemini") { const l = (await cloud.models(key)).sort((a, b) => rank(a) - rank(b) || b.localeCompare(a, "en", { numeric: true })); if (!l.length) throw new Error("Esta chave não dá acesso a nenhum modelo do Gemini."); await this.ctx.secrets.store("venom.gemini", key); await c.update("cloudModel", l.includes(c.get("cloudModel")) ? c.get("cloudModel") : l[0], G); }
    else if (P[id].paid) {
      const was = this.ctx.globalState.get("customCloud"); if (where) others.setCustom(where); let r; try { r = await others.paid(id, key); } catch (e) { if (where) others.setCustom(was); throw e; } if (where) await this.ctx.globalState.update("customCloud", where);
      const conf = this.ctx.globalState.get("providers") || {}, cur = conf[id]?.[0]; await this.ctx.secrets.store("venom." + id, key); await this.ctx.globalState.update("modelLists", { ...(this.ctx.globalState.get("modelLists") || {}), [id]: r.list }); await this.ctx.globalState.update("providers", { ...conf, [id]: [r.list.includes(cur) ? cur : r.best] }); if (!c.get("cloudModel")) await c.update("cloudModel", "gemini-flash-latest", G);
    }
    else { const l = await others.check(id, key), had = await this.has("gemini"); await this.ctx.secrets.store("venom." + id, key); await this.ctx.globalState.update("providers", { ...(this.ctx.globalState.get("providers") || {}), [id]: l }); if (id === "opencode" && !had && !P[this.leader(this.ctx)]?.paid) await this.ctx.globalState.update("firstCloud", "opencode"); if (!c.get("cloudModel")) await c.update("cloudModel", "gemini-flash-latest", G); }
    this.changed(); this.say({ t: "done", id, v: P[id].paid ? "Chave aceita. Clique em Usar como principal." : "Conectado e testado." }); await this.draw();
  }
  // Escolhe o provedor principal. Pago por uso só entra por aqui, com um clique seu.
  async lead(id) { if (!P[id] || !(await this.has(id))) return; await this.ctx.globalState.update("firstCloud", id); this.changed(); await this.draw(); }
  async on(m) {
    if (m.t === "pick" && P[m.id]?.paid) { const conf = this.ctx.globalState.get("providers") || {}; if (!((this.ctx.globalState.get("modelLists") || {})[m.id] || []).includes(m.v)) return; await this.ctx.globalState.update("providers", { ...conf, [m.id]: [m.v] }); this.changed(); return this.draw(); }
    if (m.t === "ready") return this.draw(); if (m.t === "url" && P[m.id]?.url) return void (await vscode.env.openExternal(vscode.Uri.parse(P[m.id].url)));
    if (m.t === "paste") return this.connect(m.id, await vscode.env.clipboard.readText(), m.url); if (m.t === "key") return this.connect(m.id, m.v, m.url);
    if (m.t === "test" && P[m.id]) { this.say({ t: "busy", id: m.id, v: "Testando…" }); const k = await this.ctx.secrets.get("venom." + m.id); if (P[m.id].paid) { const r = await others.paid(m.id, k); await this.ctx.globalState.update("modelLists", { ...(this.ctx.globalState.get("modelLists") || {}), [m.id]: r.list }); this.say({ t: "done", id: m.id, v: "A chave está funcionando." }); return this.draw(); } const l = m.id === "gemini" ? await cloud.models(k) : await others.check(m.id, k); if (m.id !== "gemini") await this.ctx.globalState.update("providers", { ...(this.ctx.globalState.get("providers") || {}), [m.id]: l }); this.say({ t: "done", id: m.id, v: "Está funcionando." }); return this.draw(); }
    if (m.t === "off" && P[m.id]) {
      const a = await vscode.window.showWarningMessage(`Desconectar ${P[m.id].name}?`, { modal: true, detail: "A chave é apagada do cofre do Venom. Para cancelar a chave de vez, apague também na página do provedor." }, "Desconectar"); if (!a) return;
      await this.ctx.secrets.delete("venom." + m.id); const conf = { ...(this.ctx.globalState.get("providers") || {}) }; delete conf[m.id]; await this.ctx.globalState.update("providers", conf); if (this.leader(this.ctx) === m.id) await this.ctx.globalState.update("firstCloud", m.id !== "opencode" && (await this.has("opencode")) ? "opencode" : "gemini");
      let any = false; for (const id of Object.keys(P)) any ||= await this.has(id); if (!any) { await this.cfg().update("cloudModel", undefined, G); if (this.cfg().get("routing") === "cloud") await this.cfg().update("routing", "auto", G); } this.changed(); return this.draw();
    }
    if (m.t === "tab") return m.v ? this.getTab(m.v) : (await this.cfg().update("autocomplete.next", "", G), this.draw());
    if (m.t === "mcpReady") return this.mcp.addReady(m.v); if (m.t === "mcpAdd") { await this.mcp.add(parse(m.v)); this.say({ t: "mcpOk" }); return; } if (m.t === "mcpOn") return this.mcp.turn(m.id, !!m.v); if (m.t === "mcpDrop") return this.mcp.drop(m.id);
    if (m.t === "voz" && VOICES[m.v]) { await this.cfg().update("voice.model", m.v, G); await this.draw(); if (await this.voice.ready()) this.voice.warm().catch(() => {}); return this.draw(); }
    if (m.t === "vozTeste") { this.say({ t: "vozMsg", v: "Testando…" }); return this.say({ t: "vozMsg", v: await this.voice.test() }); }
    if (m.t === "first") return this.lead(m.v);
    const ok = { routing: ["auto", "fast", "strong", "cloud"], approval: ["agent", "review", "ask", "readOnly"], "autocomplete.mode": ["auto", "manual"] }[m.k];
    if (m.t === "set" && (ok ? ok.includes(m.v) : ["model", "strongModel", "autocomplete.model"].includes(m.k) && typeof m.v === "string")) { await this.cfg().update(m.k, m.v, G); return this.draw(); }
    if (m.t === "revoke") { const p = this.projects.list().find((x) => x.root === m.v); if (p) await this.scoped(this.ctx, p.root).workspaceState.update("cloudAlways", undefined); return this.draw(); }
  }
}
module.exports = { Config, foreign };
