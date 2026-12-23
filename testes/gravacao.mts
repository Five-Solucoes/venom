import {writesCode as w} from './.tmp/guard.ts';
const s=["cd 'c:/x y' && cat > server.js << 'EOF'\nconst a=1\nEOF","echo x >> a.php","cat > \"a b.js\" <<EOF","sed -i 's/a/b/' x.js","sed -E -i s/a/b/ x","echo '{}' | tee clientes.json","printf x>a.js"],n=["node server.js > /dev/null 2>&1 &","node server.js 2>&1","npm test > saida.log","sed -n 1,5p a.js","node -e \"const f=()=>a.js\"","node -e \"if(1>0)console.log(1)\"","curl -s http://x/a.js","php -r 'echo 1;'","grep -n '=> a.js' x"];
console.log('grava:',s.filter(x=>!w(x)),'normal:',n.filter(w));
