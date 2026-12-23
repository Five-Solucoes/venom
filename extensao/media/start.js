"use strict";
const api = acquireVsCodeApi();
document.querySelectorAll("[data-run]").forEach((b) => (b.onclick = () => api.postMessage({ t: "run", v: b.dataset.run })));
addEventListener("message", ({ data: m }) => {
  if (m.t === "recent" && m.v.length) { const r = document.getElementById("recent"); r.textContent = ""; m.v.forEach((x, i) => { const b = document.createElement("button"), s = document.createElement("small"); b.textContent = x.name; s.textContent = x.dir; b.title = x.dir; b.append(s); b.onclick = () => api.postMessage({ t: "recent", v: i }); r.append(b); }); }
  if (m.t === "status") { const f = document.getElementById("status"); f.className = m.ok ? "ok" : "bad"; f.firstElementChild.textContent = m.v; }
});
api.postMessage({ t: "ready" });
