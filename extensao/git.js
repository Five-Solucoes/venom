"use strict";
// Git do projeto: o que mudou, commit, envio e desfazer. Só com o clique do usuário; o agente não chama nada daqui.
const cp = require("node:child_process"), fs = require("node:fs"), path = require("node:path");
const { SECRET } = require("./project.js");
const KEYS = /AIza[\w-]{30,}|\bsk-[\w-]{20,}|\bgh[pousr]_\w{30,}|\bgithub_pat_\w{30,}|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const IGNORE = "node_modules/\nvendor/\n.env\n.env.*\n!.env.example\n*.log\n*.pem\n*.key\n";
class Git {
  constructor(bin = "git") { this.bin = bin; }
  // fsmonitor desligado: uma configuração do repositório poderia rodar um programa só por listar arquivos.
  run(cwd, args, input, ms = 30000) {
    return new Promise((ok, no) => {
      const c = cp.execFile(this.bin, ["-c", "core.fsmonitor=false", "-c", "core.quotepath=false", "--literal-pathspecs", ...args], { cwd, timeout: ms, maxBuffer: 3e7, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0", LC_ALL: "C" } }, (e, out, err) => {
        if (!e) return ok(out); no(Object.assign(new Error(e.code === "ENOENT" ? "Não encontrei o Git neste computador." : e.killed ? "O Git demorou demais e foi interrompido." : (String(err).trim() || String(out).trim() || e.message).slice(0, 600)), { missing: e.code === "ENOENT" }));
      }); c.stdin.on("error", () => {}); c.stdin.end(input || "");
    });
  }
  async top(root) { try { return path.resolve((await this.run(root, ["rev-parse", "--show-toplevel"])).trim()); } catch (e) { if (e.missing) throw e; if (/dubious ownership/.test(e.message)) throw new Error("O Git não reconhece você como dono desta pasta."); return null; } }
  async branch(root) { return (await this.run(root, ["symbolic-ref", "--short", "-q", "HEAD"]).catch(() => "")).trim(); }
  // Lista o que mudou dentro da pasta aberta. Os caminhos são relativos à raiz do repositório.
  async changes(root) {
    const top = await this.top(root); if (!top) return null; const sub = path.relative(fs.realpathSync.native(top), fs.realpathSync.native(root)).replace(/\\/g, "/");
    const p = (await this.run(top, ["status", "--porcelain=v1", "-z", "-uall", ...(sub ? ["--", sub] : [])])).split("\0"), files = [];
    for (let i = 0; i < p.length; i++) { const l = p[i]; if (l.length < 4) continue; const x = l.slice(0, 2), file = l.slice(3), old = /[RC]/.test(x) ? p[++i] : undefined; files.push({ file, old: x.includes("R") ? old : undefined, state: /U|AA|DD/.test(x) ? "conflito" : x === "??" || x.includes("A") ? "novo" : x.includes("D") ? "apagado" : x.includes("R") ? "renomeado" : "alterado", secret: SECRET.test(file), loose: x[1] !== " " }); }
    return { top, sub, files, branch: await this.branch(top) };
  }
  // Linhas somadas e tiradas de cada arquivo desde o último commit.
  async numbers(g) {
    const m = new Map((await this.run(g.top, ["diff", "HEAD", "--numstat", "-z", "--no-renames", "--no-ext-diff"]).catch(() => "")).split("\0").filter(Boolean).map((l) => { const [a, d, f] = l.split("\t"); return [f, [+a || 0, +d || 0]]; }));
    for (const f of g.files) { let n = m.get(f.file); if (!n && f.state === "novo") try { const p = path.join(g.top, f.file); if (fs.statSync(p).size < 1e6) n = [fs.readFileSync(p, "utf8").split("\n").length, 0]; } catch {} f.add = n?.[0] || 0; f.del = n?.[1] || 0; } return g;
  }
  // Marca arquivos que parecem ter chave ou que são grandes demais.
  async inspect(top, files) {
    for (const f of files) { if (f.state === "apagado" || f.secret) continue; try { const st = fs.lstatSync(path.join(top, f.file)); if (!st.isFile()) continue; if (st.size > 2e7) f.warn = `muito grande (${Math.round(st.size / 1e6)} MB)`; else if (st.size < 2e6 && KEYS.test(fs.readFileSync(path.join(top, f.file), "utf8"))) f.warn = "parece ter uma chave ou senha"; } catch {} }
    return files;
  }
  async diff(top, files) {
    const old = files.filter((f) => f.state !== "novo" && !f.warn).flatMap((f) => [f.file, f.old].filter(Boolean)); let out = old.length ? await this.run(top, ["diff", "HEAD", "--no-color", "--no-ext-diff", "--no-textconv", "-U1", "--", ...old.slice(0, 40)]).catch(() => "") : "";
    for (const f of files.filter((f) => f.state === "novo" && !f.warn).slice(0, 8)) { try { const s = fs.readFileSync(path.join(top, f.file)); if (!s.subarray(0, 2000).includes(0)) out += `\nnovo arquivo ${f.file}\n${String(s).slice(0, 900)}\n`; } catch {} } return out;
  }
  async who(top) { const g = (k) => this.run(top, ["config", k]).then((s) => s.trim()).catch(() => ""); return { name: await g("user.name"), email: await g("user.email") }; }
  async commit(top, files, message) {
    const list = files.flatMap((f) => [f.file, f.old].filter(Boolean)).join("\0"), from = ["--pathspec-from-file=-", "--pathspec-file-nul"];
    const add = files.filter((f) => f.loose).map((f) => f.file).join("\0"); if (add) await this.run(top, ["add", "-A", ...from], add, 120000);
    // --only: o que você já tinha preparado em outros arquivos fica de fora deste commit.
    await this.run(top, ["commit", "--only", "-m", message, ...from], list, 180000); return (await this.run(top, ["rev-parse", "HEAD"])).trim();
  }
  async undo(top, hash) {
    if ((await this.run(top, ["rev-parse", "HEAD"])).trim() !== hash) throw new Error("Já existe um commit mais novo. Não desfiz nada."); const up = await this.run(top, ["branch", "-r", "--contains", hash]).catch(() => ""); if (up.trim()) throw new Error("Este commit já foi enviado. Não desfiz nada.");
    const first = await this.run(top, ["rev-parse", "-q", "--verify", "HEAD~1"]).then(() => false, () => true); await this.run(top, first ? ["update-ref", "-d", "HEAD"] : ["reset", "--soft", "HEAD~1"]);
  }
  async remote(top) {
    const branch = await this.branch(top); if (!branch) return null; const up = (await this.run(top, ["rev-parse", "--abbrev-ref", "@{u}"]).catch(() => "")).trim(), all = (await this.run(top, ["remote"])).split("\n").filter(Boolean);
    const name = up ? all.find((r) => up.startsWith(r + "/")) : all.includes("origin") ? "origin" : all[0]; if (!name) return null; const url = (await this.run(top, ["remote", "get-url", "--push", name])).trim();
    return { name, branch, to: up ? up.slice(name.length + 1) : branch, fresh: !up, url: url.replace(/\/\/[^/@]*@/, "//") };
  }
  push(top, r) { return this.run(top, ["push", ...(r.fresh ? ["-u"] : []), r.name, `HEAD:refs/heads/${r.to}`], "", 180000); }
}
module.exports = { Git, IGNORE, KEYS };
