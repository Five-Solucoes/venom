# Como contribuir

1. Para algo maior que um conserto pequeno, abra uma [sugestão](https://github.com/Five-Solucoes/venom/issues/new/choose) antes, para não perder trabalho.
2. Faça um fork, crie uma branch e mude um assunto por vez.
3. Rode os testes: `cd testes && npm ci && npm test`. Precisa do Node 24.
4. Abra o pull request para a `main` e preencha o modelo.

Ninguém grava direto na `main`. Todo pull request passa pelos testes automáticos e pela aprovação de quem cuida do projeto. Ao enviar, você concorda que a Five Soluções use a sua mudança no Venom.

## Onde fica cada coisa

| Pasta | O que tem |
|---|---|
| `extensao/` | O Venom: agentes, conexões, navegação e telas (`media/`) |
| `extensao/guard.ts` | O que o agente pode ler, gravar e rodar. Mudança aqui pede teste e explicação |
| `extensao/keys.js` | Atalhos. Depois de mudar, rode `node extensao/keys.js` para atualizar o `package.json` |
| `instalador/` | Monta o programa e o `Venom-Setup.exe` |
| `testes/` | Testes, com projetos de exemplo |

## Testar no Venom

Na pasta `extensao`, rode `npx @vscode/vsce package --no-dependencies --skip-license`. No Venom, Ctrl+Shift+A, "Instalar do VSIX".

## Prova do agente

F1, "Rodar a prova do agente": 10 projetos pequenos, resolvidos pelo agente e conferidos por um teste que ele não vê. Rode antes e depois de mexer no agente. As tarefas ficam em `extensao/provas.json`.

## Como um bug anda

`triagem` → `confirmado` com uma prioridade → pull request → versão nova. Se faltar algo, ele recebe `falta informação` e fecha sozinho depois de 28 dias sem resposta.

## Publicar uma versão (administradores)

1. Mude a versão em `extensao/keys.js`, rode `node extensao/keys.js` e junte na `main`.
2. Em [Releases](https://github.com/Five-Solucoes/venom/releases/new), crie a etiqueta `vX.Y.Z`, escreva o que mudou, marque **Set as a pre-release** e publique.
3. Em uns 10 minutos o GitHub testa, monta o instalador, anexa e torna a versão a mais nova. Aí o Venom avisa quem já usa.
