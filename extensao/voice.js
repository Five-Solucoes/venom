"use strict";
// Voz: grava o microfone pelo Windows, transcreve com o Whisper no PC e lê respostas em voz alta.
const vscode = require("vscode"), cp = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const HOST = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/";
const MODELS = { small: { name: "Normal", file: "ggml-small-q5_1.bin", size: 190085487, hash: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb" }, turbo: { name: "Mais precisa", file: "ggml-large-v3-turbo-q5_0.bin", size: 574041195, hash: "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2" } };
const PS = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command"], quote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const REC = (file) => `$ErrorActionPreference='Stop';$m=Add-Type -PassThru -Namespace V -Name M -MemberDefinition '[DllImport("winmm.dll",CharSet=CharSet.Unicode)] public static extern int mciSendString(string c,System.Text.StringBuilder r,int l,System.IntPtr h);';function S($c){$e=$m::mciSendString($c,$null,0,[IntPtr]::Zero);if($e){[Console]::Out.WriteLine("erro $e");exit 1}};S 'open new type waveaudio alias v';S 'set v time format ms bitspersample 16 channels 1 samplespersec 16000 bytespersec 32000 alignment 2';S 'record v';[Console]::Out.WriteLine('gravando');[void][Console]::In.ReadLine();S 'stop v';S ('save v "'+${quote(file)}+'"');S 'close v';[Console]::Out.WriteLine('pronto')`;
const SAY = (file, rate, wav) => `Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;$v=$s.GetInstalledVoices()|?{$_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'pt-BR'}|select -First 1;if(!$v){[Console]::Out.WriteLine('semvoz');exit 2};$s.SelectVoice($v.VoiceInfo.Name);$s.Rate=${rate};${wav ? `$s.SetOutputToWaveFile(${quote(wav)},(New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)));` : ""}$s.Speak([IO.File]::ReadAllText(${quote(file)},[Text.Encoding]::UTF8));$s.Dispose()`;
// O que faz sentido ouvir: sem código, endereços nem marcações.
function speakable(t) { return String(t).replace(/```[\s\S]*?(```|$)/g, " (trecho de código) ").replace(/`([^`\n]+)`/g, "$1").replace(/!?\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/^\s*(?:[-*]|#{1,6}|>)\s+/gm, "").replace(/[*_~|]{1,3}/g, "").replace(/\p{Extended_Pictographic}\uFE0F?/gu, "").replace(/[ \t]+/g, " ").replace(/ *\n+ */g, "\n").trim().slice(0, 4000); }
// Frases que o Whisper inventa quando só há ruído.
const GHOST = /^\s*(\[.*\]|\(.*\)|♪.*|(legendas?|legendado|transcri[çc][ãa]o).{0,40}(amara|comunidade|por).*|obrigad[oa]( por assistir)?[.!]*|tchau[.!]*|e a[íi][.!?]*)\s*$/i;
const tidy = (t) => { const s = String(t || "").replace(/\s+/g, " ").trim(); return GHOST.test(s) ? "" : s; };

class Voice {
  constructor(h) { Object.assign(this, h); this.dir = path.join(this.ctx.globalStorageUri.fsPath, "voz"); this.n = 0; this.wait = new Map(); }
  get bin() { return path.join(vscode.env.appRoot || "", "venom", "voz"); }
  get can() { return process.platform === "win32" && fs.existsSync(path.join(this.bin, "node_modules", "@fugood", "whisper.node")); }
  get kind() { return MODELS[this.cfg().get("voice.model")] ? this.cfg().get("voice.model") : "small"; }
  file(k = this.kind) { return path.join(this.dir, MODELS[k].file); }
  has(k) { try { return fs.statSync(this.file(k)).size === MODELS[k || this.kind].size; } catch { return false; } }
  // Baixa uma vez, confere e guarda. Depois disso a transcrição não usa a internet.
  async ready() {
    if (process.platform !== "win32") throw new Error("A voz funciona só no Windows."); if (!this.can) throw new Error("Esta instalação não traz a parte de voz. Instale a versão mais nova do Venom."); if (this.has()) return true; const k = MODELS[this.kind], mb = Math.round(k.size / 1e6);
    const a = await vscode.window.showInformationMessage("Preparar a voz?", { modal: true, detail: `Baixa o Whisper (${mb} MB) uma vez só. O que você falar é transcrito no seu computador e não sai dele.` }, "Baixar"); if (!a) return false;
    if (this.getting) throw new Error("A voz ainda está baixando."); this.getting = true; const part = this.file() + ".parte";
    try { await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "Baixando a voz", cancellable: true }, async (p, tk) => {
      const ac = new AbortController(); tk.onCancellationRequested(() => ac.abort()); fs.mkdirSync(this.dir, { recursive: true }); const r = await fetch(HOST + k.file, { signal: ac.signal }).catch((e) => { throw new Error(ac.signal.aborted ? "Download cancelado." : "Sem acesso à internet para baixar a voz."); }); if (!r.ok) throw new Error(`O download respondeu ${r.status}.`); const fd = fs.openSync(part, "w"), h = crypto.createHash("sha256"); let n = 0, last = 0;
      try { for await (const c of r.body) { fs.writeSync(fd, c); h.update(c); n += c.length; const x = Math.floor((n / k.size) * 100); if (x > last) { p.report({ increment: x - last, message: x + "%" }); last = x; } } } catch (e) { throw new Error(ac.signal.aborted ? "Download cancelado." : "O download foi interrompido. Tente de novo."); } finally { fs.closeSync(fd); } if (h.digest("hex") !== k.hash) throw new Error("O arquivo baixado não confere com o original. Nada foi instalado."); fs.renameSync(part, this.file());
    }); } finally { this.getting = false; try { fs.rmSync(part, { force: true }); } catch {} } this.changed?.(); return true;
  }
  // Grava até você parar. No máximo 5 minutos.
  async record() {
    if (this.rec) return; if (!(await this.ready())) return false; this.hush(); this.warm().catch(() => {}); const f = path.join(os.tmpdir(), `venom-${crypto.randomBytes(6).toString("hex")}.wav`), p = cp.spawn("powershell.exe", [...PS, REC(f)], { windowsHide: true }), r = (this.rec = { p, f, out: "" }); r.end = new Promise((ok) => p.on("close", ok)); p.on("error", () => {}); p.stdin.on("error", () => {});
    try { await new Promise((ok, no) => { const k = setTimeout(() => no(new Error("O microfone demorou a responder.")), 15000); p.stdout.on("data", (d) => { r.out += d; if (/gravando/.test(r.out)) { clearTimeout(k); ok(); } }); p.on("close", () => { clearTimeout(k); no(new Error("Não consegui usar o microfone. Confira se há um ligado e se o Windows permite: Configurações > Privacidade > Microfone > aplicativos da área de trabalho.")); }); }); } catch (e) { this.rec = null; p.kill(); throw e; }
    r.max = setTimeout(() => this.full?.(), 300000); return true;
  }
  async finish(hint, keep = true) { const r = this.rec; if (!r) return ""; this.rec = null; clearTimeout(r.max); r.p.stdin.write("\n"); await Promise.race([r.end, new Promise((ok) => setTimeout(ok, 8000))]); r.p.kill(); try { if (!keep) return ""; if (!/pronto/.test(r.out)) throw new Error("A gravação falhou. Tente de novo."); const a = await this.hear(r.f, hint); const t = a.quiet ? "" : tidy(a.v), vol = Math.max(1, Math.round(((a.top || 0) / 32768) * 100)); this.log(`voz: volume ${vol}%, formato ${a.fmt || "?"}${t || a.quiet ? "" : `, descartado: ${JSON.stringify(String(a.v || "").slice(0, 80))}`}`); if (!t) throw new Error(a.quiet ? "O microfone não captou som. Confira qual está escolhido em Configurações do Windows > Sistema > Som > Entrada." : `Não entendi nenhuma fala. O volume captado chegou a ${vol}%${vol < 15 ? ": fale mais perto ou aumente o microfone em Configurações do Windows > Sistema > Som > Entrada" : ""}.`); return t; } finally { fs.rm(r.f, { force: true }, () => {}); } }
  warm() {
    if (this.w && this.wk === this.kind) return this.w.ready; this.w?.p.kill(); const { node } = this.findPi(), env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.NODE_OPTIONS; const p = cp.spawn(node, [path.join(this.ctx.extensionPath, "whisper.js"), this.bin, this.file()], { windowsHide: true, env, stdio: ["pipe", "pipe", "ignore"] }), w = (this.w = { p }); this.wk = this.kind; let buf = "", yes, no; w.ready = new Promise((a, b) => { yes = a; no = b; }); w.ready.catch(() => {}); p.stdin.on("error", () => {});
    p.stdout.setEncoding("utf8").on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } if (m.t === "ready") { this.gpu = m.gpu; this.log(`voz: ${m.gpu ? "placa de vídeo" : "processador"}`); yes(); } else if (m.t === "dead") no(new Error("O Whisper não abriu: " + m.v)); else { this.wait.get(m.id)?.(m); this.wait.delete(m.id); } } }); p.on("error", (e) => no(e)); p.on("close", () => { no(new Error("O Whisper fechou.")); if (this.w === w) { this.w = null; for (const f of this.wait.values()) f({ error: "O Whisper fechou." }); this.wait.clear(); } }); return w.ready;
  }
  async hear(file, hint) { await this.warm(); const id = ++this.n, r = await new Promise((ok) => { this.wait.set(id, ok); this.w.p.stdin.write(JSON.stringify({ id, file, hint }) + "\n"); }); if (r.error) throw new Error(r.error); if (r.ms) this.log(`voz: ${r.s.toFixed(1)} s de fala em ${(r.ms / 1000).toFixed(1)} s`); return r; }
  hush() { const s = this.saying; this.saying = null; s?.kill(); }
  // Lê em voz alta com a voz em português do Windows, sem internet.
  async say(text, done) {
    this.hush(); const t = speakable(text); if (!t) return done?.(); if (process.platform !== "win32") throw new Error("A leitura em voz alta funciona só no Windows."); const f = path.join(os.tmpdir(), `venom-${crypto.randomBytes(6).toString("hex")}.txt`); fs.writeFileSync(f, t); let out = ""; const p = (this.saying = cp.spawn("powershell.exe", [...PS, SAY(f, 1)], { windowsHide: true })); p.stdout.on("data", (d) => (out += d)); p.on("error", () => {});
    p.on("close", () => { fs.rm(f, { force: true }, () => {}); if (this.saying === p) this.saying = null; done?.(); if (/semvoz/.test(out)) vscode.window.showWarningMessage("Venom: o Windows não tem uma voz em português do Brasil. Instale em Configurações > Hora e idioma > Fala."); });
  }
  // Confere tudo sem usar o microfone: o Windows fala uma frase para um arquivo e o Whisper transcreve.
  async test() {
    const say = "Adicione um botão para salvar o pedido e rode os testes."; this.say(say).catch(() => {}); if (!this.has() || !this.can) return ""; const t = path.join(os.tmpdir(), `venom-${crypto.randomBytes(6).toString("hex")}`); fs.writeFileSync(t + ".txt", say);
    try { await new Promise((ok) => cp.spawn("powershell.exe", [...PS, SAY(t + ".txt", 0, t + ".wav")], { windowsHide: true }).on("close", ok).on("error", ok)); if (!fs.existsSync(t + ".wav")) return ""; const r = await this.hear(t + ".wav"); return `Testado: o Whisper entendeu "${tidy(r.v)}" em ${(r.ms / 1000).toFixed(1).replace(".", ",")} s, ${this.gpu ? "na placa de vídeo" : "no processador"}.`; } finally { for (const x of [".txt", ".wav"]) fs.rm(t + x, { force: true }, () => {}); }
  }
  dispose() { this.hush(); this.rec?.p.kill(); this.w?.p.kill(); }
}
module.exports = { Voice, MODELS, speakable, tidy };
