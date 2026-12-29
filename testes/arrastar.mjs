// A mudança no editor precisa achar os dois pontos, uma vez só, e avisar se uma versão nova do editor mudar.
import a from "assert"; import { arrastar } from "../instalador/arrastar.mjs";
const t = 'x;_startBlockingIframeDragEvents(){this.element&&(this.element.style.pointerEvents="none")}y;let i=this.findTargetGroupView(t);i&&(this._overlay=this.z(i))';
const r = arrastar(t); a.match(r, /five\.venom/); a.match(r, /mainThreadWebview-venom/); a.equal(arrastar(r), r); a.throws(() => arrastar("nada")); a.throws(() => arrastar(t + t)); console.log("PASSOU");
