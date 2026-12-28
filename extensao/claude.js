"use strict";
// Abre o Claude Code oficial: no terminal, se o comando existir; senão, no aplicativo do Claude. O login e a conta são tratados só por ele: o Venom não vê, não guarda e não repassa nada.
const vscode = require("vscode"), fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const PAGE = "https://code.claude.com/docs/en/setup";
function find(env = process.env, win = process.platform === "win32", home = os.homedir()) {
  const names = win ? ["claude.exe", "claude.cmd"] : ["claude"], dirs = [...String(env.PATH || env.Path || "").split(win ? ";" : ":").filter(Boolean), path.join(home, ".local", "bin"), ...(win && env.APPDATA ? [path.join(env.APPDATA, "npm")] : []), ...(win && env.LOCALAPPDATA ? [path.join(env.LOCALAPPDATA, "Microsoft", "WinGet", "Links")] : [])];
  for (const d of dirs) for (const n of names) { const f = path.join(d.replace(/^"|"$/g, ""), n); try { if (path.isAbsolute(f) && fs.statSync(f).isFile()) return f; } catch {} }
}
// O aplicativo do Claude guarda os dados nesta pasta. O link é o oficial: ele abre a pasta e pede a sua confirmação lá.
function app(env = process.env, plat = process.platform, home = os.homedir()) { const d = plat === "win32" ? env.APPDATA && path.join(env.APPDATA, "Claude") : plat === "darwin" ? path.join(home, "Library", "Application Support", "Claude") : path.join(home, ".config", "Claude"); return !!d && fs.existsSync(d); }
const link = (cwd) => "claude://code/new" + (cwd ? "?folder=" + encodeURIComponent(cwd) : "");
async function open(cwd) {
  const exe = find(); if (!exe && app()) return void (await vscode.env.openExternal(link(cwd))); // texto, não Uri: o Uri trocaria o "=" por %3D
  if (!exe) { const a = await vscode.window.showInformationMessage("O Claude Code não está instalado neste computador.", { modal: true, detail: "É um programa da Anthropic, separado do Venom, e usa a sua conta do Claude. Instale pela página oficial e clique aqui de novo." }, "Abrir a página oficial"); if (a) await vscode.env.openExternal(vscode.Uri.parse(PAGE)); return; }
  const cmd = /\.cmd$/i.test(exe);
  // Sem estas variáveis, ele usa a sua assinatura, e não uma chave de API cobrada à parte.
  vscode.window.createTerminal({ name: "Claude Code", cwd, shellPath: cmd ? process.env.ComSpec || "cmd.exe" : exe, shellArgs: cmd ? ["/c", exe] : [], env: { ANTHROPIC_API_KEY: null, ANTHROPIC_AUTH_TOKEN: null } }).show();
}
module.exports = { find, app, link, open };
