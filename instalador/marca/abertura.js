"use strict";
// Tira a abertura quando a tela do Venom está pronta. Se algo pedir a sua atenção ou demorar demais, sai antes.
(() => {
  const el = document.getElementById("venom-abertura"), t0 = performance.now(); let bar = 0, ok = 0; if (!el) return;
  const end = () => { clearInterval(k); el.classList.add("fim"); setTimeout(() => el.remove(), 700); };
  const k = setInterval(() => {
    const now = performance.now(), t = now - t0; if (document.querySelector(".monaco-dialog-box, .monaco-dialog-modal-block") || t > 12000) return end();
    if (document.querySelector(".statusbar-item")) bar ||= now; const views = [...document.querySelectorAll("iframe.webview")], ready = document.querySelector('[id="five.venom.venom.agents"]') && views.every((v) => v.classList.contains("ready"));
    if (ready) ok ||= now; else ok = 0; if ((ok && now - ok > 350 && t > 1500) || (bar && now - bar > 3500)) end();
  }, 90);
})();
