// Escolha de modelos, busca no texto das conversas, limpeza de cópias e microfone.
const a=require("assert"),fs=require("fs"),path=require("path"),os=require("os"),{execFileSync:x}=require("child_process"),M=require("module"),L=M._load;let answer,said;
const vs={window:{showWarningMessage:async(t,o)=>{said=t+"\n"+o?.detail;return answer},showInformationMessage:async()=>answer},EventEmitter:class{event(){}fire(){}},ThemeIcon:class{},TreeItem:class{},TreeItemCollapsibleState:{},env:{},commands:{executeCommand:async()=>{}},workspace:{},Uri:{file:f=>({fsPath:f})}};M._load=(n,...k)=>n==="vscode"?vs:L(n,...k);
const {arrange}=require("../extensao/providers.js"),{Store}=require("../extensao/store.js"),P=require("../extensao/projects.js");
a.deepEqual(arrange(["a","b","c","d"]),["a","b","c"]);a.deepEqual(arrange(["a","b","c","d"],["d","a"]),["d","a"]);a.deepEqual(arrange(["a","b"],["sumiu"]),["a","b"]);
(async()=>{
  const D=fs.mkdtempSync(path.join(os.tmpdir(),"venom-org-")),S=new Store(D,"/p");
  S.begin("Tela de login");S.add({t:"user",v:"Faça a tela"});S.add({t:"delta",v:"Criei a validação do "});S.add({t:"delta",v:"CARTÃO de crédito em src/cartao.js"});S.save();const id=S.cur.id;S.close();S.begin("Outra");S.add({t:"user",v:"nada"});S.add({t:"tool",v:"cartao"});S.save();
  let r=await S.grep("validacao do cartao");a.equal(r.length,1);a.equal(r[0].id,id);a.match(r[0].text,/validação do CARTÃO/);a.equal((await S.grep("ca")).length,0);a.equal((await S.grep("inexistente")).length,0);a.equal((await S.grep("tela",20,()=>false)).length,0);r=await S.grep("tela");a.ok(r[0].me);
  S.open(id);S.add({t:"user",v:"agora o boleto"});S.save();a.equal((await S.grep("boleto")).length,1,"lê de novo quando muda");
  // Cópias: só sai a que não guarda nada
  const R=path.join(D,"proj");fs.mkdirSync(R);const git=(d,...k)=>x("git",["-c","user.name=a","-c","user.email=a@a.a",...k],{cwd:d,stdio:"pipe"}).toString();git(R,"init","-q","-b","main");fs.writeFileSync(path.join(R,"a.txt"),"1");git(R,"add",".");git(R,"commit","-qm","um");
  const mem={},ctx={globalState:{get:k=>mem[k],update:async(k,v)=>{mem[k]=v}},workspaceState:{get(){},update(){}},globalStorageUri:{fsPath:path.join(D,"base")}},p=new P.Projects(ctx,{},()=>R,async()=>({}),()=>({get(){}}));a.ok(p.base);
  const mk=n=>{const d=path.join(D,n);git(R,"worktree","add","-q","-b","venom/"+n,d);p.keep([...p.all(),{root:d,of:R,title:n,branch:"venom/"+n,base:"main"}]);return d};
  const limpa=mk("limpa"),suja=mk("suja"),nova=mk("nova"),usada=mk("usada"),fora=mk("fora");fs.writeFileSync(path.join(suja,"b.txt"),"x");fs.writeFileSync(path.join(nova,"c.txt"),"x");git(nova,"add",".");git(nova,"commit","-qm","dois");fs.rmSync(fora,{recursive:true});
  const s=Object.fromEntries((await p.survey([usada])).map(y=>[y.title,y]));a.ok(s.limpa.done);a.equal(s.suja.files,1);a.ok(!s.suja.done);a.equal(s.nova.left,1);a.ok(!s.nova.done);a.ok(s.usada.busy&&!s.usada.done);a.ok(s.fora.gone);
  answer=undefined;await p.clean([usada]);a.ok(fs.existsSync(limpa),"sem o seu sim, nada sai");a.match(said,/limpa/);a.ok(!/suja|nova|usada/.test(said));answer="Remover";a.equal(await p.clean([usada]),1);a.ok(!fs.existsSync(limpa));for(const d of [suja,nova,usada])a.ok(fs.existsSync(d));a.deepEqual(p.all().map(c=>c.title).sort(),["nova","suja","usada"]);a.ok(!/venom\/limpa/.test(git(R,"branch")));
  fs.rmSync(D,{recursive:true});
  const v=fs.readFileSync(path.join(__dirname,"../extensao/voice.js"),"utf8"),f=new Function(v.match(/const PS = [^\n]+/)[0]+v.match(/const WINMM = [\s\S]*?(?=\nconst MICS)/)[0]+";return REC")();a.ok(f("a.wav").includes("record v")&&!f("a.wav").includes("semmic"));a.ok(f("a.wav","Mic d'água").includes("'Mic d''água'"));
  console.log("PASSOU");
})().catch(e=>{console.log("FALHOU",e);process.exit(1)});
