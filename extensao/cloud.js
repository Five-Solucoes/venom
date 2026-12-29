"use strict";
// Ponte para o Gemini. A chave fica no cofre do editor e só é colocada aqui, na saída.
// O agente, o terminal e os arquivos do projeto nunca a recebem.
const http = require("node:http"), crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const others = require("./providers.js"), native = require("./native.js");
let HOST = "https://generativelanguage.googleapis.com";
const setHost = (h) => (HOST = h); // usado só nos testes
const PATTERNS = [/\bsk-or-v1-\w{20,}/g, /\bxai-[\w-]{20,}/g, /\bnvapi-[\w-]{20,}/g, /\b[0-9a-f]{32}\.[A-Za-z0-9]{16}\b/g, /AIza[\w-]{30,}/g, /\bAQ\.[\w-]{30,}/g, /\bsk-[\w-]{20,}/g, /\bgh[pousr]_\w{30,}/g, /\bAKIA[A-Z0-9]{16}\b/g, /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g];

// Valores secretos do .env do projeto, para apagar do que sai mesmo que apareçam em outro arquivo.
// Aceita vários projetos: o aberto e os que você liberou para leitura. Olha a raiz e uma pasta abaixo, como server/.env.
function envValues(roots) {
  const list = [].concat(roots).filter(Boolean), out = new Set(); if (!list.length) return [];
  list.forEach((root, k) => {
    envOf(root, k > 0).forEach((v) => out.add(v)); let dirs = []; try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^(node_modules|vendor|\.git|dist|build)$/.test(e.name)).slice(0, 80); } catch {}
    for (const d of dirs) envOf(path.join(root, d.name), true).forEach((v) => out.add(v));
  });
  const where = list.join("\n").toLowerCase(); return [...out].filter((v) => !where.includes(v.toLowerCase())).sort((a, b) => b.length - a.length); // apagar um pedaço do caminho deixaria o agente perdido
}
function envOf(root, strict) {
  const out = new Set();
  let names = []; try { names = fs.readdirSync(root).filter((n) => /^\.env(\.|$)/i.test(n) && !/\.(example|sample|dist)$/i.test(n)); } catch {}
  for (const n of names) for (const l of (() => { try { return fs.readFileSync(path.join(root, n), "utf8").split(/\r?\n/); } catch { return []; } })()) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]*(?:KEY|SECRET|PASS|PASSWORD|TOKEN|SENHA|CREDENTIAL|DSN|DATABASE_URL|USERNAME|HOST)[A-Z0-9_]*)\s*=\s*(.*?)\s*$/i.exec(l); if (!m || (strict && !/KEY|SECRET|PASS|TOKEN|SENHA|CREDENTIAL|DSN|DATABASE_URL/i.test(m[1]))) continue;
    const v = m[2].replace(/^(["'])(.*)\1$/, "$2"); if (v.length >= 6 && !/^(localhost|127\.0\.0\.1|null|true|false|root)$/i.test(v)) out.add(v);
  }
  return out;
}
function scrub(body, values) {
  let n = 0; for (const v of values) { const j = JSON.stringify(v).slice(1, -1); for (const x of new Set([j, v])) { const p = body.split(x); if (p.length > 1) { n += p.length - 1; body = p.join("[SEGREDO REMOVIDO]"); } } }
  for (const re of PATTERNS) body = body.replace(re, () => (n++, "[SEGREDO REMOVIDO]"));
  return { body, n };
}
function explain(status, text) {
  let m = text; try { const j = JSON.parse(text); m = (Array.isArray(j) ? j[0] : j).error.message; } catch {}
  if (status === 429) return "O limite grátis do Gemini acabou por agora. Espere um pouco ou use o modelo local. O limite por dia volta de madrugada.";
  if (status === 401 || status === 403 || /api key/i.test(m)) return "O Google recusou a chave. Crie outra no AI Studio e conecte de novo em \"Configurações\".";
  if (status === 404) return "Esse modelo do Gemini não existe ou não está liberado para a sua chave. Conecte de novo em \"Configurações\".";
  return `Gemini respondeu ${status}: ${String(m).slice(0, 200)}`;
}
const wait = (ms, sig) => new Promise((ok) => { const t = setTimeout(ok, ms); sig?.addEventListener("abort", () => { clearTimeout(t); ok(); }); });

class Bridge {
  constructor({ extra = async () => [], key, model, root, allowed, note, status = () => {}, log = () => {}, used = () => {}, first = 60000, stall = 120000 }) { Object.assign(this, { extra, key, model, root, allowed, note, status, log, used, first, stall }); this.secret = crypto.randomBytes(24).toString("hex"); }
  async start() {
    if (this.server) return this.url;
    const handler = (q, r) => this.handle(q, r).catch((e) => { this.log(`erro interno: ${e.message}`); if (!r.headersSent) r.writeHead(400, { "content-type": "application/json" }); r.end(JSON.stringify({ error: { code: 400, message: "Falha na ligação com o Gemini: " + e.message, status: "FAILED_PRECONDITION" } })); });
    const open = (host, port) => new Promise((ok, no) => { const s = http.createServer(handler); s.requestTimeout = 0; s.once("error", no).listen({ port, host, ipv6Only: host === "::1" }, () => ok(s)); });
    // Atende em IPv4 e IPv6 na mesma porta: em alguns PCs só um dos dois responde.
    this.servers = [await open("127.0.0.1", 0)]; const port = this.servers[0].address().port; this.server = this.servers[0];
    let six = true; try { this.servers.push(await open("::1", port)); } catch { six = false; }
    this.url = `http://${six ? "localhost" : "127.0.0.1"}:${port}/${this.secret}/v1beta`; this.log(`ponte aberta, IPv6 ${six ? "sim" : "não"}`);
    return this.url;
  }
  stop() { for (const s of this.servers || []) { s.close(); s.closeAllConnections?.(); } this.servers = []; this.server = null; }
  async handle(q, r) {
    const fail = (c, m) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify({ error: { code: c, message: m, status: "FAILED_PRECONDITION" } })); };
    const u = new URL(q.url, "http://x"), base = `/${this.secret}/v1beta/models/`, see = u.pathname.startsWith(base + "venom-visao:"), quick = see || u.pathname.startsWith(base + "venom-rapido:"), pre = base + (see ? "venom-visao:" : quick ? "venom-rapido:" : this.model() + ":"); // venom-rapido: modelos leves para os exploradores
    if (q.method !== "POST" || !u.pathname.startsWith(pre) || !["generateContent", "streamGenerateContent"].includes(u.pathname.slice(pre.length))) return fail(404, "Rota não permitida.");
    if (!this.allowed()) return fail(400, "O envio para o Gemini não foi autorizado nesta tarefa.");
    const key = await this.key(); if (!key && !(await this.extra()).length) return fail(400, "Nenhuma nuvem conectada. Abra Configurações.");
    const parts = []; for await (const c of q) parts.push(c);
    let raw = Buffer.concat(parts).toString("utf8"); const pics = []; if (see) raw = raw.replace(/"data":"([A-Za-z0-9+/=]{200,})"/g, (_, d) => `"data":"#foto${pics.push(d) - 1}#"`); // a limpeza de segredos não pode mexer nos bytes da imagem
    const clean = scrub(raw, [...(this.hide?.() || []), ...envValues(this.root())]), n = clean.n, body = clean.body.replace(/#foto(\d+)#/g, (x, i) => pics[i] ?? x);
    if (n && n > (this.last || 0)) this.note(`Tirei ${n} ${n === 1 ? "segredo" : "segredos"} do texto antes de enviar.`);
    this.last = n;
    const ac = new AbortController(); r.on("close", () => ac.abort());
    const rest = u.pathname.slice(pre.length) + (u.searchParams.get("alt") === "sse" ? "?alt=sse" : ""); let plain = false, resign = false;
    const build = (m) => { try {
      const j = JSON.parse(body); if (!plain && !/2\.\d/.test(m)) { const c = ((j.generationConfig ??= {}).thinkingConfig ??= {}); c.includeThoughts = true; if (!c.thinkingLevel && j.contents?.at(-1)?.parts?.some((p) => p.functionResponse)) c.thinkingLevel = "low"; } // depois de usar uma ferramenta, pensa menos
      if (resign) for (const c of j.contents || []) for (const p of c.parts || []) if (p.thoughtSignature || p.functionCall) p.thoughtSignature = "skip_thought_signature_validator";
      return JSON.stringify(j); // troca de modelo no meio da conversa
    } catch { return body; } };
    this.busyUntil ??= new Map(); const free = (m) => (this.busyUntil.get(m) || 0) < Date.now(), first = this.model(); const keys = new Map(); let chain = [first], tried = new Set(), waits = 0, net = 0, last = "";
    // Modelo ocupado ou sem cota: fica 10 min de lado e o próximo Flash assume, sem parar a tarefa.
    const next = async () => { if (chain.length === 1) { if (key) this.names ??= await models(key).catch(() => null); const own = order(first, this.names || []), more = await this.extra(), lite = own.slice(1).filter((n) => /lite/.test(n)), of = (re) => more.filter((x) => re.test(x.model)).map((x) => x.model); for (const x of more) keys.set(x.model, x.key);
      const go = of(/^opencode/), lead = more.filter((x) => x.first).map((x) => x.model), paid = lead.filter((x) => others.LIST[others.split(x).id].paid); chain = [...lead, first, ...go, ...own.slice(1).filter((n) => !lite.includes(n)), ...of(/^zai/), ...lite, ...of(/^openrouter/)]; chain = [...new Set(chain)]; if (see) chain = [...new Set([...go.filter((x) => /glm-5\.3-flash/.test(x)), first, ...own.slice(1), ...paid])]; else if (quick) chain = [...new Set([...go.filter((x) => /flash/.test(x)), ...lite, ...chain.filter((x) => !paid.includes(x)), ...paid])]; /* tarefas pequenas nunca gastam do pago se houver outro */ if (!key) chain = chain.filter((m) => others.split(m)); } return chain.find((m) => !tried.has(m) && free(m)); };
    const ahead1 = (await this.extra()).some((x) => x.first);
    let model = key && free(first) && !ahead1 && !quick ? first : (await next()) || (key ? first : (chain.length ? chain : (await this.extra()).map((x) => x.model))[0]);
    const swap = async (why, ms) => { this.used({ model, ok: false, why }); tried.add(model); this.busyUntil.set(model, Date.now() + ms); const m = await next(); if (!m) return false; this.note(`${others.label(model)} ${why}. Continuando com ${others.label(m)}.`); this.log(`troca: ${model} -> ${m}`); model = m; return true; };
    const retry = async (ms, why) => { this.note(why); this.status("Esperando para tentar de novo…"); await wait(ms, ac.signal); return !ac.signal.aborted; };
    this.log(`pedido recebido do agente, ${body.length} caracteres`);
    for (;;) {
      // Cada tentativa tem prazo: sem resposta, avisa e tenta de novo em vez de esperar para sempre.
      const one = new AbortController(), t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(1) + " s", stopAll = () => one.abort(); ac.signal.addEventListener("abort", stopAll);
      let late = false, timer; const arm = (ms) => { clearTimeout(timer); timer = setTimeout(() => { late = true; one.abort(); }, ms); };
      const end = () => { clearTimeout(timer); ac.signal.removeEventListener("abort", stopAll); };
      const alt = others.split(model); this.status(`Esperando ${alt ? others.LIST[alt.id].name : "o Gemini"} responder…`); arm(this.first);
      try {
        if (alt) {
          const nat = native.KIND[alt.id], ka = keys.get(model), mem = (this.mem ??= new native.Memory()), notes = alt.id === "deepseek" ? (this.notes ??= new Map()) : null; this.session ??= crypto.randomUUID(); let ask, url, h, nextKey;
          if (nat) { const x = nat.body(JSON.parse(body), alt.model, { mem, plain, session: this.session }); ask = JSON.stringify(x.body); nextKey = x.next; url = others.URLS[alt.id] + nat.path; h = nat.headers(ka); } else { ask = others.toOpenAI(body, alt.model, alt.id === "opencode", notes); url = others.URLS[alt.id] + "/chat/completions"; h = others.head(ka, alt.id === "opencode" ? this.session : ""); }
          const g = await fetch(url, { method: "POST", headers: h, body: ask, signal: one.signal, redirect: "error" }); this.log(`${model} respondeu ${g.status} em ${secs()}`);
          if (g.ok) {
            let out; const beat = (n) => { arm(this.stall); if (n && Date.now() - (this.told || 0) > 1000) { this.told = Date.now(); this.status(n.name === "submit_plan" ? "Montando o plano…" : n.name === "ask_user" ? "Preparando a pergunta…" : n.act ? `Escrevendo a alteração, ${n.act} caracteres…` : n.text ? "Escrevendo…" : "Pensando…"); } }; try { out = nat ? await native.read(alt.id, g, beat, nextKey, mem) : await others.toGemini(g, beat, notes); } catch (e) { if (ac.signal.aborted || late) throw e; end(); this.log(`${model}: ${e.message}`); if (await swap(`falhou (${e.message})`, 300000)) continue; return fail(400, `${others.label(model)} falhou: ${e.message}`); }
            end(); this.used({ model, in: out.usageMetadata.promptTokenCount, cached: out.usageMetadata.cachedContentTokenCount, out: out.usageMetadata.candidatesTokenCount, ms: Date.now() - t0 }); this.log(`terminou em ${secs()}`); const sse = rest.endsWith("alt=sse"); r.writeHead(200, { "content-type": sse ? "text/event-stream" : "application/json" }); return void r.end(sse ? `data: ${JSON.stringify(out)}\n\n` : JSON.stringify(out));
          }
          const t = await g.text(); end(); if (nat && !plain && g.status === 400 && /think|effort|output_config|signature|bound to|reasoning|summary|encrypted|include/i.test(t)) { this.log(`${model}: 400 ${native.said(t).slice(0, 160)}; tentando sem raciocínio guardado`); plain = true; mem.clear(); continue; }
          const w = Number(g.headers.get("retry-after")) || 0, day = /per.?day|daily|weekly|monthly|usage limit/i.test(t), what = g.status === 401 || g.status === 403 ? "recusou a chave" : g.status === 402 || /insufficient_quota|credit balance|insufficient.balance/i.test(t) ? "está sem crédito" : g.status === 429 ? (day ? (alt.id === "opencode" ? "chegou ao limite da assinatura" : "ficou sem cota grátis hoje") : "chegou ao limite") : g.status === 404 ? "não está liberado para esta chave" : g.status >= 500 ? "está sobrecarregado" : `recusou o pedido (${g.status})`;
          this.log(`${model}: ${g.status} ${others.said(t).slice(0, 160)}`); if (await swap(what, g.status === 429 && !day ? Math.max(w, 60) * 1000 : g.status >= 500 ? 600000 : 3600000)) continue;
          if (others.LIST[alt.id].paid && !(await next())) return fail(400, `${others.label(model)} ${what}: ${native.said(t).slice(0, 200)}`); if (waits++ < 1 && g.status === 429 && !day) { if (await retry(Math.min(Math.max(w, 20), 60) * 1000, "Todos os modelos estão ocupados. Tento de novo em instantes.")) continue; return; }
          return fail(400, "Nenhum modelo da nuvem está disponível agora. Clique em Continuar daqui a alguns minutos ou use o modelo local.");
        }
        const g = await fetch(`${HOST}/v1beta/models/${model}:${rest}`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: build(model), signal: one.signal }); this.log(`${model} respondeu ${g.status} em ${secs()}`);
        if (g.ok) {
          let n = 0, last = ""; const type = g.headers.get("content-type") || "application/json";
          if (g.body) for await (const c of g.body) { arm(this.stall); if (!n) this.log(`primeiros dados em ${secs()}`); n += c.length; last = (last + Buffer.from(c).toString("latin1")).slice(-6000); if (!r.headersSent) r.writeHead(200, { "content-type": type }); if (!r.write(c)) await new Promise((ok) => { r.once("drain", ok); r.once("close", ok); }); }
          const pick = (k) => Number([...last.matchAll(new RegExp(`"${k}":\\s*(\\d+)`, "g"))].at(-1)?.[1] || 0);
          end(); this.used({ model, in: pick("promptTokenCount"), cached: pick("cachedContentTokenCount"), out: pick("candidatesTokenCount") + pick("thoughtsTokenCount"), ms: Date.now() - t0 }); this.log(`terminou em ${secs()}, ${n} bytes`); if (!r.headersSent) r.writeHead(200, { "content-type": type }); return void r.end();
        }
        const t = await g.text(); end();
        if (g.status === 400 && !resign && /signature/i.test(t)) { resign = true; continue; }
        if (g.status === 400 && !plain && /think/i.test(t)) { plain = true; continue; }
        const s = Number(/"retryDelay":\s*"([\d.]+)s"/.exec(t)?.[1] || 0), daily = /PerDay/i.test(t) || s > 65; last = explain(g.status, t);
        if (g.status >= 500 && (await swap("está sobrecarregado", 600000))) continue;
        if (g.status === 429 && (daily || s > 10 || !s) && (await swap(daily ? "ficou sem cota grátis hoje" : "chegou ao limite por minuto", daily ? 3600000 : Math.max(s, 60) * 1000))) continue;
        if ((g.status === 404 || g.status === 429) && model !== first && (await swap("não está liberado para esta chave", 3600000))) continue;
        if ((g.status >= 500 || (g.status === 429 && !daily)) && waits++ < 2) { const w = s || 15; if (await retry(w * 1000 + 500, `Todos os modelos estão ocupados. Tento de novo em ${Math.ceil(w)} s.`)) { if (g.status >= 500) { tried.clear(); model = first; } continue; } return; }
        return fail(400, g.status >= 500 ? "Todos os modelos da nuvem estão ocupados agora. Clique em Continuar daqui a alguns minutos ou use o modelo local." : last); // 400 evita que o agente fique insistindo
      } catch (e) {
        end(); if (ac.signal.aborted) return void this.log("cancelado");
        const why = late ? `sem resposta por ${secs()}` : e.cause?.code || e.cause?.message || e.message; this.log(`falhou: ${why}`);
        if (r.headersSent) { r.destroy(); return; }
        if (late && (await swap("não respondeu a tempo", 600000))) continue;
        if (!late && net++ < 1) { if (await retry(1000, `Não consegui falar com o Google (${why}). Tentando mais uma vez.`)) continue; return; }
        return fail(400, late ? "O Gemini não respondeu a tempo em nenhum modelo. Clique em Continuar daqui a alguns minutos ou use o modelo local." : `Não consegui falar com o Google (${why}). Confira a internet, o antivírus ou a VPN.`);
      }
    }
  }
}
async function models(key) {
  const r = await fetch(`${HOST}/v1beta/models?pageSize=200`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(20000) }), t = await r.text();
  if (!r.ok) throw new Error(explain(r.status, t));
  return (JSON.parse(t).models || []).filter((m) => m.supportedGenerationMethods?.includes("generateContent")).map((m) => m.name.replace(/^models\//, "")).filter((n) => /^gemini-/.test(n) && !/(image|tts|audio|live|embedding|robotics|computer-use|banana|decision)/.test(n));
}
// Ordem de reserva: só modelos Flash, os mais novos primeiro e os Lite por último.
function order(first, names) {
  const v = (n) => Number(/gemini-([\d.]+)/.exec(n)?.[1] || 0), lite = (n) => /lite/.test(n);
  const rest = names.filter((n) => n !== first && /flash/.test(n) && !/-\d{3,}$|-\d\d-\d{2,}/.test(n) && (v(n) >= 2.5 || /latest/.test(n))).sort((a, b) => lite(a) - lite(b) || /preview/.test(a) - /preview/.test(b) || v(b) - v(a));
  const full = rest.filter((n) => !lite(n)), small = rest.filter(lite); return [first, ...full.slice(0, 3), ...small.slice(0, 2)];
}
module.exports = { host: () => HOST, Bridge, models, scrub, envValues, explain, setHost, order };
