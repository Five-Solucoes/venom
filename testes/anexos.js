const a=require("assert"),fs=require("fs"),path=require("path"),os=require("os"),A=require("../extensao/anexos.js"),P=require("../extensao/project.js");
const D=fs.mkdtempSync(path.join(os.tmpdir(),"venom-anexos-")),S=path.join(__dirname,"dados-anexos"),r=f=>fs.readFileSync(path.join(S,f)),B=s=>Buffer.from(s);
(async()=>{
  let x=A.save(D,[{name:"nota.pdf",data:new Uint8Array(r("nota.pdf")).buffer},{name:"texto.docx",data:r("texto.docx")},{name:"vazio.pdf",data:r("vazio.pdf")},{name:"Certificado Empresa.pfx",data:B("SEGREDO-DO-CERTIFICADO")},{name:"nfe.xml",data:B("<a/>")}]);
  a.deepEqual(x.bad,[]);a.deepEqual(x.ok.map(y=>y.path),["anexos/nota.pdf","anexos/texto.docx","anexos/vazio.pdf","anexos/Certificado Empresa.pfx","anexos/nfe.xml"]);a.ok(x.ok[3].secret&&!x.ok[0].secret);a.equal(fs.readFileSync(path.join(D,".gitignore"),"utf8"),"*.pfx\n");a.ok(!(await P.walk(D)).some(f=>/pfx/.test(f)));
  const t=await A.tell(D,x.ok.map(y=>y.path));a.match(t.text,/\[página 1\]\nEmissão de nota fiscal/);a.match(t.text,/\[página 2\]\nCódigo do serviço 1\.07/);a.match(t.text,/Olá & bem-vindo\nFim/);a.match(t.text,/Certificado Empresa\.pfx.*não leia/);a.ok(!t.text.includes("SEGREDO"));a.match(t.text,/nfe\.xml \(4 B\): leia/);a.ok(t.notes.some(n=>/vazio\.pdf.*escaneada/.test(n)));
  // Repetido não duplica; nome igual com conteúdo diferente não sobrescreve
  a.equal(A.save(D,[{name:"nfe.xml",data:B("<a/>")}]).ok[0].path,"anexos/nfe.xml");a.equal(A.save(D,[{name:"nfe.xml",data:B("<b/>")}]).ok[0].path,"anexos/nfe (2).xml");a.equal(fs.readFileSync(path.join(D,"anexos/nfe.xml"),"utf8"),"<a/>");
  a.equal(A.save(D,[{name:"b.txt",data:B("1")}],".").ok[0].path,"b.txt");A.save(D,[{name:"x.PFX",data:B("1")}]);a.equal(fs.readFileSync(path.join(D,".gitignore"),"utf8"),"*.pfx\n");
  for(const [i,o] of [["../../fora.txt","fora.txt"],["C:\\x\\y.pdf","y.pdf"],["..","arquivo"],["CON.txt","_CON.txt"],["a<b>:c?.pdf","a_b__c_.pdf"],["",'arquivo'],["fim. ","fim"]])a.equal(A.clean(i),o);
  a.equal(A.save(D,[{name:"../../fora.txt",data:B("1")}]).ok[0].path,"anexos/fora.txt");a.equal(A.save(D,[{name:"a",data:"texto"}]).bad.length,1);
  a.equal((await A.tell(D,["../fora","/etc/passwd","nada.pdf"])).text,"");
  fs.writeFileSync(path.join(D,"ruim.pdf"),"nao e pdf");fs.writeFileSync(path.join(D,"ruim.docx"),"nao");const u=await A.tell(D,["ruim.pdf","ruim.docx"]);a.equal(u.notes.length,2);
  if(process.platform!=="win32"){const E=fs.mkdtempSync(path.join(os.tmpdir(),"venom-link-"));fs.symlinkSync(os.tmpdir(),path.join(E,"anexos"));a.equal(A.save(E,[{name:"venom-x.txt",data:B("1")}]).ok.length,0);fs.rmSync(E,{recursive:true})}
  fs.rmSync(D,{recursive:true});console.log("PASSOU");process.exit(0);
})().catch(e=>{console.log("FALHOU",e);process.exit(1)});
