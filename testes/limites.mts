// A trava do agente com .venomignore, comandos bloqueados e os arquivos que só o usuário muda.
import fs from 'fs';import a from 'assert';import path from 'path';
process.env.VENOM_COPY='1';process.env.VENOM_MODE='agent';process.env.VENOM_REGRAS=path.resolve('../extensao/regras.js');process.env.VENOM_BLOCK='["npm publish","npm test"]';
const m:any=await import('./.tmp/guard.ts?limites');const h:any={};const tools:any={};m.default({on:(n:any,f:any)=>(h[n]=f),registerTool(t:any){tools[t.name]=t},registerCommand(){}});
const D='/tmp/venom-limites';fs.rmSync(D,{recursive:true,force:true});fs.mkdirSync(D+'/clientes',{recursive:true});fs.mkdirSync(D+'/.venom');fs.writeFileSync(D+'/clientes/a.txt','x');fs.writeFileSync(D+'/b.txt','x');fs.writeFileSync(D+'/.venomignore','clientes/\n');fs.symlinkSync(D+'/clientes/a.txt',D+'/atalho.txt');
const asks:any[]=[],ctx={cwd:D,hasUI:true,ui:{confirm:async(_:any,d:any)=>{asks.push(JSON.parse(d));return true},input:async()=>'ok'}};const go=async(toolName:string,input:any)=>{asks.length=0;const r=await h.tool_call({toolName,input},ctx);return{r,n:asks.length,input}};
let x=await go('read',{path:'clientes/a.txt'});a.match(x.r.reason,/venomignore/);x=await go('read',{path:'atalho.txt'});a.match(x.r.reason,/venomignore/);x=await go('read',{path:'b.txt'});a.equal(x.r,undefined);
x=await go('write',{path:'clientes/novo.txt',content:'x'});a.match(x.r.reason,/venomignore/);
for(const p of ['.venomignore','.venom/hooks.json','.VENOM/Hooks.json']){x=await go('write',{path:p,content:'{}'});a.match(x.r.reason,/limites/,p)}
x=await go('bash',{command:'cat b.txt'});a.equal(x.n,0);x=await go('bash',{command:'cat clientes/a.txt'});a.ok(x.n===1||/venom-teste-/.test(x.input.command),'pergunta ou roda na cópia sem o arquivo');if(/venom-teste-/.test(x.input.command)){const d=/cd '([^']+)'/.exec(x.input.command)![1];a.ok(!fs.existsSync(d+'/clientes/a.txt'));a.ok(fs.existsSync(d+'/b.txt'))}
x=await go('bash',{command:'grep -rn x .'});a.equal(x.n,0);a.match(x.input.command,/--exclude-dir='clientes'/);x=await go('bash',{command:'git diff'});a.match(x.input.command,/clientes/);
for(const c of ['npm publish','echo oi && npm publish','npm test']){x=await go('bash',{command:c});a.match(x.r.reason,/bloqueou/,c)}x=await go('terminal',{action:'start',command:'npm publish'});a.match(x.r.reason,/bloqueou/);
a.ok(tools.skill);x=await go('skill',{name:'x'});a.equal(x.r,undefined);console.log('PASSOU');process.exit(0);
