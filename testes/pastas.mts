// O agente lê outros projetos só depois da liberação, e nunca altera nada lá.
import fs from 'fs';import a from 'assert';import path from 'path';import os from 'os';import {createRequire} from 'module';
const B=path.join(os.tmpdir(),'venom-pastas'),D=B+'/meu',O=B+'/dev dev/hub.com.br',L=B+'/solta',F=B+'/lista.json';fs.rmSync(B,{recursive:true,force:true});
for(const d of [D,O+'/src/fundo',O+'/clientes',O+'/.git',L])fs.mkdirSync(d,{recursive:true});fs.writeFileSync(F,'[]');fs.writeFileSync(D+'/b.txt','x');fs.writeFileSync(O+'/src/a.php','achei');fs.writeFileSync(O+'/.env','S=1');fs.writeFileSync(O+'/clientes/c.txt','achei');fs.writeFileSync(O+'/.venomignore','clientes/\n');fs.writeFileSync(L+'/n.txt','x');fs.symlinkSync(O+'/.env',L+'/disfarce.txt');
process.env.VENOM_COPY='0';process.env.VENOM_MODE='readOnly';process.env.VENOM_REGRAS=path.resolve('../extensao/regras.js');process.env.VENOM_PASTAS=F;
const R=createRequire(import.meta.url)(process.env.VENOM_REGRAS);
const m:any=await import('./.tmp/guard.ts?pastas');const h:any={};m.default({on:(n:any,f:any)=>(h[n]=f),registerTool(){},registerCommand(){}});
let say=true;const asks:any[]=[],ctx:any={cwd:D,hasUI:true,ui:{confirm:async(t:any,d:any)=>{const x=JSON.parse(d);asks.push([t,x]);if(say&&t==='venom:folder')fs.writeFileSync(F,JSON.stringify([...JSON.parse(fs.readFileSync(F,'utf8')),...x.paths]));return say},input:async()=>'ok'}};
const go=async(toolName:string,input:any,c=ctx)=>{asks.length=0;const r=await h.tool_call({toolName,input},c);return{r,n:asks.length,input}};
const semTela={...ctx,hasUI:false};
let x=await go('read',{path:O+'/src/a.php'},semTela);a.match(x.r.reason,/não foi liberada/);
say=false;x=await go('read',{path:O+'/src/a.php'});a.equal(x.n,1);a.match(x.r.reason,/não liberou/);x=await go('bash',{command:`ls "${O}"`});a.match(x.r.reason,/não liberou/);
say=true;x=await go('bash',{command:`ls -la "${O}/src/fundo"`});a.equal(x.r,undefined);a.deepEqual(asks[0],['venom:folder',{paths:[fs.realpathSync(O)]}],'libera a raiz do projeto');
for(const c of [`cat "${O}/src/a.php"`,`cd "${O}" && ls src`,`find "${O}" -name "*.php"`,`git -C "${O}" status`,`cd "${O}" && git log --oneline`]){x=await go('bash',{command:c});if(/git -C/.test(c)){a.ok(x.r.block);continue}if(/git log/.test(c))a.match(x.input.command,/fsmonitor=false/);a.equal(x.r,undefined,c);a.equal(x.n,0,c)}
x=await go('bash',{command:`grep -rn achei "${O}"`});a.equal(x.r,undefined);a.match(x.input.command,/--exclude-dir='clientes'/,'respeita o .venomignore de lá');a.match(x.input.command,/\.env/);
x=await go('read',{path:O+'/src/a.php'},semTela);a.equal(x.r,undefined,'explorador usa a mesma liberação');
x=await go('read',{path:O+'/.env'});a.ok(x.r.block);x=await go('read',{path:O+'/clientes/c.txt'});a.match(x.r.reason,/venomignore/);x=await go('bash',{command:`cat "${O}/clientes/c.txt"`});a.ok(x.r.block);x=await go('bash',{command:`cat "${O}/.env"`});a.ok(x.r.block);x=await go('read',{path:L+'/disfarce.txt'});a.ok(x.r.block,'atalho para o .env');
for(const c of [`rm "${O}/src/a.php"`,`echo x > "${O}/n.txt"`,`cp b.txt "${O}/"`]){x=await go('bash',{command:c});a.ok(x.r.block,c)}
for(const t of ['write','edit']){x=await go(t,{path:O+'/src/novo.php',content:'x',edits:[]});a.ok(x.r.block,t)}
x=await go('read',{path:L+'/n.txt'});a.equal(x.n,1);a.equal(asks[0][1].paths[0],fs.realpathSync(L));
x=await go('bash',{command:'ls /'});a.match(x.r.reason,/ampla demais/);x=await go('bash',{command:`ls "${os.homedir()}"`});a.match(x.r.reason,/ampla demais/);x=await go('bash',{command:'ls /nao/existe'});a.match(x.r.reason,/NÃO EXISTE/);
for(const d of ['/',os.homedir(),path.join(os.homedir(),'.ssh'),path.dirname(os.homedir())])a.ok(R.broad(d),d);
const T=(s:string)=>R.paths(s);a.deepEqual(T(`analise ${O} e tambem ${L}, por favor`),[O,L]);a.deepEqual(T(`veja "${O}/src".`),[O+'/src']);a.deepEqual(T('use https://site.com/tmp e src/tmp e 10/20'),[]);
// Windows: barra invertida entre aspas é texto comum, mas não vira escape
a.equal(m.readOnly('cat "a\\$(id)"',D),undefined);a.equal(m.readOnly('cat "x\\" ; rm b.txt "',D),undefined);
const w:string[]=[];m.readOnly('ls "C:\\Users\\ana\\dev"',D,w);a.ok(w.length===1||process.platform!=='win32');
console.log('PASSOU');process.exit(0);
