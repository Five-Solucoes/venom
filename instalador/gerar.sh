#!/usr/bin/env bash
# Baixa as partes, confere cada uma e gera o Venom-Setup.exe. Precisa de Node 24, unzip, jq, curl e makensis.
set -euo pipefail
cd "$(dirname "$0")"
EDITOR_V=1.143.17232   # VSCodium
IDIOMA_V=1.131.0       # pacote de português do VS Code
NODE_V=24.24.0         # Node que acompanha o agente
VERSAO=$(node -p "require('../extensao/package.json').version")
baixar() { curl -fsSL --retry 3 -o "$2" "$1"; }
mkdir -p base node

if [ ! -f base/VSCodium/VSCodium.exe ]; then
  Z=VSCodium-win32-x64-$EDITOR_V.zip; U=https://github.com/VSCodium/vscodium/releases/download/$EDITOR_V
  baixar "$U/$Z" "$Z"; baixar "$U/$Z.sha256" "$Z.sha256"
  echo "$(cut -d' ' -f1 "$Z.sha256")  $Z" | sha256sum -c -
  rm -rf base/VSCodium; unzip -q "$Z" -d base/VSCodium; rm "$Z" "$Z.sha256"
fi
if ! ls -d base/*language-pack-pt-br* >/dev/null 2>&1; then
  J=$(curl -fsSL --retry 3 https://open-vsx.org/api/MS-CEINTL/vscode-language-pack-pt-BR/$IDIOMA_V)
  baixar "$(jq -r .files.download <<<"$J")" idioma.vsix; S=$(jq -r '.files.sha256 // empty' <<<"$J")
  if [ -n "$S" ]; then echo "$(curl -fsSL "$S" | cut -d' ' -f1)  idioma.vsix" | sha256sum -c -; fi
  rm -rf tmp; unzip -q idioma.vsix -d tmp; mv tmp/extension base/language-pack-pt-br; rm -rf tmp idioma.vsix
fi
if [ ! -f node/package/bin/node.exe ]; then T=$(npm pack --silent "node-win-x64@$NODE_V"); tar xzf "$T" -C node; rm "$T"; fi
(cd motor && npm ci --omit=dev --os=win32 --cpu=x64 --ignore-scripts --no-audit --no-fund)
(cd voz && npm ci --force --omit=optional --ignore-scripts --no-audit --no-fund)
(cd busca && ONNXRUNTIME_NODE_INSTALL=skip npm ci --ignore-scripts --no-audit --no-fund)
if [ ! -f busca/vc/msvcp140.dll ]; then   # bibliotecas do Visual C++, assinadas pela Microsoft
  baixar https://files.pythonhosted.org/packages/c2/6e/7ba5696e9d8c1bcb01352f06e441497c308e84f75aba598400646ab31ca7/msvc_runtime-14.51.36231-cp313-cp313-win_amd64.whl vc.zip
  echo "f3c3ac4f733a774f6ae209567e533bfde6f72dc1c10977733bfe09ce01e5b624  vc.zip" | sha256sum -c -
  unzip -qjo vc.zip '*/data/msvcp140.dll' '*/data/msvcp140_1.dll' '*/data/msvcp140_atomic_wait.dll' '*/Scripts/vcruntime140.dll' '*/Scripts/vcruntime140_1.dll' -d busca/vc; rm vc.zip
fi
npm ci --no-audit --no-fund

node montar.mjs base app ../extensao
(cd app && find . -maxdepth 1 -type f -printf '  Delete "$INSTDIR\\%f"\n') > arquivos.nsh
{ printf '\xEF\xBB\xBF'; cat venom.nsi; } > v.nsi
makensis -V2 -DVERSAO="$VERSAO" -DTAMANHO="$(du -sk app | cut -f1)" v.nsi
sha256sum Venom-Setup.exe
