"use strict";
const { PLAIN } = require("./interface.js");
// Navegador de teste do agente: o Edge ou o Chrome do PC, invisível e com perfil próprio e vazio. Só abre servidores locais do projeto.
const cp = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
function find() {
  const e = process.env, w = [e.ProgramFiles, e["ProgramFiles(x86)"], e.LOCALAPPDATA].filter(Boolean);
  const all = process.platform === "win32" ? w.flatMap((d) => [path.join(d, "Microsoft", "Edge", "Application", "msedge.exe"), path.join(d, "Google", "Chrome", "Application", "chrome.exe")]) : process.platform === "darwin" ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"] : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/microsoft-edge"];
  return all.find((f) => fs.existsSync(f));
}
// Roda dentro da página: acha o elemento por seletor, texto, rótulo ou placeholder.
const FIND = `(t) => { const seen = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" }, n = (s) => (s || "").replace(/\\s+/g, " ").trim().toLowerCase(); let all = []; try { all = [...document.querySelectorAll(t)] } catch {} if (all.length) return all.find(seen) || all[0];
  const q = n(t), c = [...document.querySelectorAll("button,a,input,select,textarea,label,summary,[role],[onclick]")].filter(seen), name = (e) => [e.innerText, e.value && /^(submit|button)$/.test(e.type) ? e.value : "", e.placeholder, e.getAttribute("aria-label"), e.title, e.name, e.labels?.[0]?.innerText].map(n).filter(Boolean); let e = c.find((e) => name(e).includes(q)) || c.find((e) => name(e).some((x) => x.includes(q))); if (e?.tagName === "LABEL" && e.control) e = e.control; return e || null }`;
const LOOK = `(() => { const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" }, cut = (s, n) => (s || "").replace(/\\s+/g, " ").trim().slice(0, n); const els = [...document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea")].filter(seen).slice(0, 40).map((e) => { const id = e.id ? "#" + CSS.escape(e.id) : e.name ? e.tagName.toLowerCase() + '[name="' + e.name + '"]' : ""; return e.tagName.toLowerCase() + " " + id + " " + JSON.stringify(cut(e.innerText || e.labels?.[0]?.innerText || e.placeholder || e.getAttribute("aria-label") || "", 50)) + (e.disabled ? " desativado" : "") + (/^(checkbox|radio)$/.test(e.type) ? (e.checked ? " marcado" : "") : e.type !== "password" && e.value && e.tagName !== "BUTTON" ? " valor=" + JSON.stringify(cut(e.value, 40)) : "") }); const d = document.documentElement; return { title: document.title, url: location.href, text: (document.body?.innerText || "").replace(/\\n{3,}/g, "\\n\\n").slice(0, 3500), els, wide: d.scrollWidth > d.clientWidth + 2 } })()`;
class Page {
  constructor(ports, dir, shot) { Object.assign(this, { ports, dir, shot }); this.n = 0; this.calls = new Map(); }
  local(url) { const u = new URL(url); return u.protocol === "http:" && LOCAL.has(u.hostname) && this.ports().includes(u.port || "80"); }
  async start() {
    if (this.child) return; const bin = find(); if (!bin) throw new Error("Não achei o Edge nem o Chrome neste computador.");
    this.prof = fs.mkdtempSync(path.join(os.tmpdir(), "venom-pagina-")); const c = (this.child = cp.spawn(bin, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${this.prof}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--disable-background-networking", "--disable-component-update", "--mute-audio", ...(process.getuid?.() === 0 ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true }));
    const dead = (why) => { if (this.child !== c) return; this.child = null; for (const p of this.calls.values()) p.no(new Error(why)); this.calls.clear(); const d = this.prof; setTimeout(() => fs.rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }, () => {}), 500).unref?.(); };
    c.on("error", (e) => dead("O navegador não abriu: " + e.message)); c.on("exit", () => dead("O navegador fechou.")); c.stdio[3].on("error", () => {}); c.stdio[4].on("error", () => {});
    let buf = []; c.stdio[4].on("data", (d) => { let i; while ((i = d.indexOf(0)) >= 0) { buf.push(d.subarray(0, i)); const s = Buffer.concat(buf).toString("utf8"); buf = []; d = d.subarray(i + 1); try { this.got(JSON.parse(s)); } catch {} } if (d.length) buf.push(d); });
    const { targetInfos } = await this.cdp("Target.getTargets", {}, null); const t = targetInfos.find((x) => x.type === "page") || { targetId: (await this.cdp("Target.createTarget", { url: "about:blank" }, null)).targetId }; this.target = t.targetId;
    this.sid = (await this.cdp("Target.attachToTarget", { targetId: t.targetId, flatten: true }, null)).sessionId;
    await Promise.all([["Page.enable"], ["Runtime.enable"], ["Network.enable"], ["Log.enable"], ["Fetch.enable", { patterns: [{ resourceType: "Document" }] }], ["Browser.setDownloadBehavior", { behavior: "deny" }]].map(([m, p]) => this.cdp(m, p)));
  }
  cdp(method, params = {}, sid = this.sid) { return new Promise((ok, no) => { if (!this.child) return no(new Error("O navegador fechou.")); const id = ++this.n, k = setTimeout(() => { this.calls.delete(id); no(new Error("A página não respondeu em 20 s.")); }, 20000); this.calls.set(id, { ok: (v) => { clearTimeout(k); ok(v); }, no: (e) => { clearTimeout(k); no(e); } }); this.child.stdio[3].write(JSON.stringify({ id, method, params, ...(sid ? { sessionId: sid } : {}) }) + "\0"); }); }
  got(m) {
    if (m.id) { const p = this.calls.get(m.id); this.calls.delete(m.id); return void (m.error ? p?.no(new Error(m.error.message)) : p?.ok(m.result)); }
    const p = m.params, say = (s) => { if (this.log.length < 25 && !this.log.includes(s)) this.log.push(s.slice(0, 400)); }; if (m.sessionId !== this.sid) { if (m.method === "Target.targetCreated" && p.targetInfo.type === "page" && p.targetInfo.targetId !== this.target) this.cdp("Target.closeTarget", { targetId: p.targetInfo.targetId }, null).catch(() => {}); return; }
    if (m.method === "Fetch.requestPaused") { let ok = false; try { ok = p.request.url === "about:blank" || this.local(p.request.url); } catch {} if (!ok) say(`bloqueado: a página tentou abrir ${p.request.url}`); this.cdp(ok ? "Fetch.continueRequest" : "Fetch.failRequest", ok ? { requestId: p.requestId } : { requestId: p.requestId, errorReason: "BlockedByClient" }).catch(() => {}); }
    else if (m.method === "Runtime.exceptionThrown") { const e = p.exceptionDetails; say(`erro de JavaScript: ${(e.exception?.description || e.text).split("\n").slice(0, 3).join(" ")}`); }
    else if (m.method === "Runtime.consoleAPICalled" && (p.type === "error" || p.type === "warning")) say(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description ?? "").join(" ")}`);
    else if (m.method === "Network.requestWillBeSent") { this.reqs.set(p.requestId, `${p.request.method} ${p.request.url}`); this.busy.add(p.requestId); }
    else if (m.method === "Network.responseReceived") { if (p.type === "Document") this.status = p.response.status; if (p.response.status >= 400 && !/\/favicon\.ico$/.test(p.response.url)) say(`resposta ${p.response.status}: ${this.reqs.get(p.requestId) || p.response.url}`); }
    else if (m.method === "Network.loadingFinished") this.busy.delete(p.requestId);
    else if (m.method === "Network.loadingFailed") { this.busy.delete(p.requestId); if (!p.canceled && p.errorText !== "net::ERR_BLOCKED_BY_CLIENT") say(`falhou: ${this.reqs.get(p.requestId)} (${p.errorText})`); }
    else if (m.method === "Page.javascriptDialogOpening") { say(`aviso da página (${p.type}): ${p.message}`); this.cdp("Page.handleJavaScriptDialog", { accept: true }).catch(() => {}); }
  }
  // Espera a página ficar 400 ms sem pedidos novos.
  async calm(ms = 8000) { const end = Date.now() + ms; let q = Date.now(); await wait(120); while (Date.now() < end) { const s = await this.js("document.readyState").catch(() => "loading"); if (this.busy.size || s !== "complete") q = Date.now(); if (Date.now() - q > 400) return; await wait(100); } }
  async js(expression) { const r = await this.cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] || r.exceptionDetails.text); return r.result.value; }
  async step(s) {
    const t = JSON.stringify(String(s.target || "")), v = String(s.value ?? "");
    if (s.do === "wait") { const end = Date.now() + 8000; while (Date.now() < end) { if (await this.js(`(() => { const t = ${t}; try { if (document.querySelector(t)) return true } catch {} return document.body.innerText.toLowerCase().includes(t.toLowerCase()) })()`)) return; await wait(150); } throw new Error(`não apareceu: ${s.target}`); }
    if (s.do === "press") { const k = { Enter: ["Enter", 13, "\r"], Tab: ["Tab", 9], Escape: ["Escape", 27] }[v]; if (!k) throw new Error("tecla não aceita: use Enter, Tab ou Escape"); for (const type of ["keyDown", "keyUp"]) await this.cdp("Input.dispatchKeyEvent", { type, key: k[0], code: k[0], windowsVirtualKeyCode: k[1], ...(k[2] && type === "keyDown" ? { text: k[2] } : {}) }); return this.calm(4000); }
    const at = await this.js(`(() => { const e = (${FIND})(${t}); if (!e) return null; e.scrollIntoView({ block: "center", behavior: "instant" }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); return { x, y, tag: e.tagName, type: e.type || "", off: !!e.disabled, over: top && top !== e && !e.contains(top) && !top.contains(e) && ![...(e.labels || [])].some((l) => l.contains(top)) ? top.tagName.toLowerCase() + (top.id ? "#" + top.id : "") : "" } })()`);
    if (!at) throw new Error(`não achei na página: ${s.target}`); if (at.off) throw new Error(`está desativado: ${s.target}`);
    if (s.do === "click") { if (at.over) throw new Error(`${s.target} está coberto por ${at.over}, não dá para clicar`); for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await this.cdp("Input.dispatchMouseEvent", { type, x: at.x, y: at.y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 }); return this.calm(5000); }
    if (s.do !== "fill") throw new Error(`ação desconhecida: ${s.do}`);
    const direct = at.tag === "SELECT" || /^(date|time|datetime-local|month|week|color|range)$/.test(at.type);
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(at.tag)) throw new Error(`${s.target} não é um campo`);
    const val = await this.js(`(() => { const e = (${FIND})(${t}), v = ${JSON.stringify(v)}; e.focus(); if (${direct}) { let x = v; if (e.tagName === "SELECT") { const o = [...e.options].find((o) => o.value === v || o.text.trim() === v); if (!o) return "?"; x = o.value } Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value").set.call(e, x); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })) } else e.select?.(); return "" })()`);
    if (val === "?") throw new Error(`${s.target} não tem a opção ${v}`); if (!direct) { if (v) await this.cdp("Input.insertText", { text: v }); else await this.js(`document.execCommand("delete")`); } return this.calm(2500);
  }
  async run(p) {
    clearTimeout(this.idle); this.log = []; this.reqs = new Map(); this.busy = new Set(); this.status = 0; const done = [];
    try {
      if (p.url && !this.local(p.url)) throw new Error("Só posso abrir um servidor local que esteja rodando em um terminal aberto por você com start. Use http://localhost:PORTA/."); if (!p.url && !this.child) throw new Error("Falta a url.");
      await this.start(); const small = p.size === "mobile"; await this.cdp("Emulation.setDeviceMetricsOverride", { width: small ? 390 : 1280, height: small ? 844 : 800, deviceScaleFactor: 1, mobile: small });
      if (p.url) { const r = await this.cdp("Page.navigate", { url: p.url }); if (r.errorText) throw new Error(`A página não abriu: ${r.errorText}`); await this.calm(); }
      let bad = ""; for (const [i, s] of (p.steps || []).slice(0, 15).entries()) { const name = `${s.do} ${s.target || s.value || ""}`.trim(); try { await this.step(s); done.push(`${i + 1}. ${name}: ok`); } catch (e) { bad = `${i + 1}. ${name}: FALHOU, ${e.message}`; done.push(bad); break; } }
      const v = await this.js(LOOK), plain = await this.js(PLAIN).catch(() => []); this.last = null; let pic = ""; try { const { data } = await this.cdp("Page.captureScreenshot", { format: "jpeg", quality: 72 }); fs.mkdirSync(this.dir, { recursive: true }); pic = `f${Date.now().toString(36)}.jpg`; fs.writeFileSync(path.join(this.dir, pic), Buffer.from(data, "base64")); this.last = { data, title: v.title || "", small }; for (const f of fs.readdirSync(this.dir).filter((f) => /^f\w+\.jpg$/.test(f)).sort().slice(0, -60)) fs.unlinkSync(path.join(this.dir, f)); this.shot(pic, `${v.title || v.url}${small ? " (celular)" : ""}`); } catch {}
      return `${v.title || "(sem título)"} | ${v.url}${this.status ? ` | status ${this.status}` : ""}${small ? " | tela de celular 390x844" : ""}\n${done.length ? `Passos:\n${done.join("\n")}\n` : ""}${this.log.length ? `Problemas:\n- ${this.log.join("\n- ")}` : "Nenhum erro no console nem na rede."}${v.wide ? "\n- a página passa da largura da tela (rolagem lateral)" : ""}${plain.length ? `\nAparência:\n- ${plain.join("\n- ")}` : ""}\n\nCampos e botões:\n${v.els.join("\n") || "(nenhum)"}\n\nTexto visível:\n${v.text || "(página vazia)"}`;
    } catch (e) { return "ERRO: " + e.message + (done.length ? `\nPassos feitos:\n${done.join("\n")}` : "") + (this.log.length ? `\nProblemas:\n- ${this.log.join("\n- ")}` : ""); }
    finally { this.idle = setTimeout(() => this.close(), 180000); this.idle.unref?.(); }
  }
  close() { clearTimeout(this.idle); const c = this.child; if (!c) return; this.cdp("Browser.close", {}, null).catch(() => {}); setTimeout(() => { if (c.exitCode === null) c.kill(); }, 1500).unref?.(); }
}
module.exports = { Page, find };
