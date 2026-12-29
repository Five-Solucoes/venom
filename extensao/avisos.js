"use strict";
// Aviso do Windows quando o agente precisa de você ou termina, e o Venom não está na frente.
const cp = require("node:child_process"), path = require("node:path"), ID = "Five.Venom";
// Os textos vão por variável de ambiente, nunca dentro do script.
const PS = `$ErrorActionPreference='Stop'
$k='HKCU:\\Software\\Classes\\AppUserModelId\\'+$env:VENOM_AV_ID
if(!(Test-Path $k)){New-Item -Path $k -Force|Out-Null}
New-ItemProperty -Path $k -Name DisplayName -Value 'Venom' -PropertyType String -Force|Out-Null
if($env:VENOM_AV_ICONE){New-ItemProperty -Path $k -Name IconUri -Value $env:VENOM_AV_ICONE -PropertyType String -Force|Out-Null}
[void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom,ContentType=WindowsRuntime]
$e={param($t)[System.Security.SecurityElement]::Escape($t)}
$x=New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast activationType="protocol" launch="'+(& $e $env:VENOM_AV_LINK)+'"><visual><binding template="ToastGeneric"><text>'+(& $e $env:VENOM_AV_TITULO)+'</text><text>'+(& $e $env:VENOM_AV_TEXTO)+'</text></binding></visual>'+$(if($env:VENOM_AV_SOM -eq '1'){''}else{'<audio silent="true"/>'})+'</toast>')
$t=New-Object Windows.UI.Notifications.ToastNotification $x
$t.Tag=$env:VENOM_AV_TAG
$t.Group='venom'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:VENOM_AV_ID).Show($t)`;
const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f\u007f\uFFFE\uFFFF]+/g, " ").replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
function toast({ title, text, link, icon, tag, sound }) {
  if (process.platform !== "win32") return Promise.resolve(false);
  return new Promise((ok) => {
    const exe = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    cp.execFile(exe, ["-NoProfile", "-NonInteractive", "-Command", PS], { windowsHide: true, timeout: 20000, env: { ...process.env, VENOM_AV_ID: ID, VENOM_AV_TITULO: clean(title, 80), VENOM_AV_TEXTO: clean(text, 160), VENOM_AV_LINK: link, VENOM_AV_SOM: sound ? "1" : "0", VENOM_AV_ICONE: icon || "", VENOM_AV_TAG: clean(tag, 60) || "venom" } }, (e, _o, err) => ok(e ? clean(err || e.message, 300) : true));
  });
}
// O que dizer em cada momento. Devolve null quando não é caso de avisar.
function says(m, since) {
  if (m.t === "approve") return { ask: true, text: m.kind === "folder" ? "Quer ler outro projeto. Permitir?" : m.kind === "command" ? `Quer rodar: ${m.command || ""}` : m.kind === "write" || m.kind === "edit" ? `Quer alterar ${m.path || "um arquivo"}` : m.kind === "mcp" ? `Quer usar ${m.title || "uma ferramenta"}` : "Precisa da sua aprovação" };
  if (m.t === "questions") return { ask: true, text: m.v?.[0]?.q || "Tem uma pergunta para você" };
  if (m.t === "cloud") return { ask: true, text: "Precisa da sua permissão para usar a nuvem" };
  if (m.t === "secret") return { ask: true, text: "Tem uma senha no pedido. O que fazer com ela?" };
  if (m.t === "plan") return { ask: true, text: "O plano está pronto para você ver" };
  if (m.t === "busy" && !m.v && !m.stopped && since && Date.now() - since > 15000) return { text: m.failed ? "Parou por causa de um erro" : "Terminou a tarefa" };
  return null;
}
module.exports = { toast, says, clean };
