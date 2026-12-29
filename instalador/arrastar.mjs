// Arquivo arrastado do Windows para uma tela do Venom vai para a tela. Sem isto, o editor pega o arquivo e abre em outra aba, perguntando se você confia nele.
const PARTS = [
  [/_startBlockingIframeDragEvents\(\)\{this\.element&&\(/g, () => '_startBlockingIframeDragEvents(){this.element&&this.extension?.id?.value!=="five.venom"&&('],
  [/let (\w+)=this\.findTargetGroupView\((\w+)\);\1&&\(this\._overlay=/g, (m, g, t) => `let ${g}=this.findTargetGroupView(${t});${g}&&!(e.dataTransfer?.types.includes("Files")&&/^mainThreadWebview-venom\\./.test(${g}.activeEditor?.viewType||""))&&(this._overlay=`],
];
export function arrastar(t) { if (t.includes('!=="five.venom"&&(')) return t; for (const [re, to] of PARTS) { if ((t.match(re) || []).length !== 1) throw new Error("não achei onde liberar o arrastar: " + re.source.slice(0, 40)); t = t.replace(re, to); } return t; }
