// Os casos reais em que a edição falhava à toa, e os que têm de continuar falhando com uma explicação que resolve.
import a from 'assert';import {preview,tidy,calm,_banned} from './.tmp/guard.ts';
const P=(src:string,...e:any[])=>{const [f,...more]=e;return preview('edit',{path:'x',...f,...(more.length?{more}:{})},src)},E=(o:string,n:string,all?:boolean)=>({oldText:o,newText:n,...(all?{all}:{})});
const S='model A {\n  id String\n  serie String\n}\nconst x = f("um");\nconst y = f("um");\n';
a.equal(P(S,E('  id String','  id Int'),E('  id String','  id Int')).text,S.replace('id String','id Int'),'repetido');
a.equal(P(S,E('x','x'),E('  serie String','  serie Int')).text,S.replace('serie String','serie Int'),'enchimento');
a.equal(P(S,E('{\n  id String','{\n  id Int'),E('  id String','  id Int')).text,S.replace('id String','id Int'),'dentro do maior');
let r=P(S,E('f("um")','g()'));a.match(r.error!,/2 vezes, nas linhas 5, 6/);a.match(r.error!,/all: true/);a.match(r.error!,/5\| const x/);
a.equal(P(S,E('f("um")','g()',true)).text,S.replaceAll('f("um")','g()'));
r=P(S,E('  id Strin\n  serie Texto','x'));a.match(r.error!,/mais parecido/);a.match(r.error!,/2\|   id String\n3\|   serie String/);
a.match(P(S,E('nada disso existe aqui','x')).error!,/Leia o arquivo/);
r=P(S,E('  id String','  id Int'),E('zzz qqq','x'));a.match(r.error!,/Trecho 2 de 2/);a.match(r.error!,/outros trechos estão certos/);
a.match(P(S,E('  id String\n  serie','a'),E('  serie String','b')).error!,/trechos 1 e 2 mexem/);
a.match(P(S,E('  id Texto','  id String')).error!,/já está no arquivo \(linha 2\)/);a.match(P(S,E('','b')).error!,/vazio/);
a.equal(P('diz “olá” – sim\n',E('diz "olá" - sim','oi')).text,'oi\n','aspas curvas');
a.equal(P('a\r\nb\r\na\r\n',E('a','c',true)).text,'c\r\nb\r\nc\r\n','crlf');
// apagar um pedaço que também está em outro trecho não pode sumir em silêncio
a.equal(tidy([E('a b c','a b c d'),E('b','')]).length,2);a.equal(tidy([E('a b c','a X c'),E('b','X')]).length,1);a.equal(tidy([E('b b c','X b c'),E('b','X')]).length,2);
const no=(c:string)=>_banned.some(([re]:any)=>re.test(calm(c)));
for(const c of ["node -e \"console.log(process.env.PORT)\"","node -e \"process.env.DATABASE_URL='file:./dev.sqlite'\"","test -f server/.env && echo \"server/.env EXISTE\" || echo \"sem server/.env\"","[ -f .env ] && echo sim","ls server/prisma; ls server/.env 2>/dev/null","grep -n \"BILLING\\|\\.env\" scripts/deploy.py | head -20","echo \"copie o .env.example para .env\"","npx vite build && node -e 'import.meta.env.X'"])a.ok(!no(c),'devia passar: '+c);
for(const c of ["cat .env","cat server/.env | head","grep . .env","grep -n X .env a.js","grep -rn .env .","grep -e x .env","grep -f .env a","cp .env x","ls .env | xargs cat","test -f .env && cat .env","echo x > .env","echo x >> server/.env","cat .en* .env","node --env-file=.env a.js","source .env","cat process.env.local","cat < .env","echo $(cat .env)","echo `cat .env`","test -f .env; . ./.env","type .env","tee .env","[ -f .env ] || cat $x .env","ls -la .env;cat .env","find . -name .env","head -1 import.meta.env.production","test -s .env -a -f x","eval 'cat .env'","python - <<E\nopen('.env')\nE","mv .env.x .env"])a.ok(no(c),'devia travar: '+c);
console.log('PASSOU');
