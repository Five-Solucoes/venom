<p align="center"><img src="instalador/marca/icone.svg" width="96" alt=""></p>
<h1 align="center">Venom</h1>
<p align="center">Editor de código com agentes de IA. Em português, grátis e com a IA que você já tem.</p>
<p align="center"><a href="https://github.com/Five-Solucoes/venom/releases/latest"><b>Baixar para Windows</b></a> · <a href="extensao/docs/README.md">Documentação</a> · <a href="https://github.com/Five-Solucoes/venom/issues/new/choose">Contar um problema</a></p>

<p align="center"><img src="imagens/agente.gif" width="480" alt="O agente refaz uma tela, tira uma foto da página para conferir o visual e pede licença antes do git push"></p>
<p align="center"><sub>Demonstração acelerada.</sub></p>

## Instalar

Baixe o `Venom-Setup.exe` da [versão mais nova](https://github.com/Five-Solucoes/venom/releases/latest) e siga o instalador. Funciona no Windows 10 e 11, de 64 bits, e não precisa de administrador.

O instalador ainda não tem assinatura digital, então o Windows mostra um aviso: clique em **Mais informações** e **Executar assim mesmo**. Na primeira vez, um guia prepara a IA, as linguagens e os atalhos.

## O que ele faz

- **Agentes** que leem, editam e testam o projeto. Vários ao mesmo tempo, cada um na sua cópia. Você mantém ou desfaz.
- **Agentes sempre à mão**: a tela deles fica fixa na primeira aba. `Ctrl+Alt+A` ou o botão no canto de baixo vai e volta do editor.
- **Skills, hooks e automações**: tarefas prontas com `/nome`, comandos que rodam depois do agente e pedidos com hora marcada.
- **Só pergunta no que importa:** instalar, testar e compilar rodam direto. Publicar, enviar para o Git e apagar esperam o seu sim.
- **Continua de onde parou:** se o Venom fechar no meio de uma tarefa, um clique retoma com a memória da conversa.
- **Telas bonitas:** ao testar uma página, um modelo com visão olha a foto e aponta o que melhorar.
- **Lê sites e documentação:** mande um link e o agente lê a página, sem `curl` nem pedido de licença. Só sites públicos, e só leitura.
- **Limites seus**: comandos liberados e bloqueados, e um `.venomignore` para o que o agente não pode ler.
- **Tab que prevê a próxima edição:** mude um nome e vá aceitando as outras trocas só com Tab. Usa a nuvem mais rápida entre as que você conectou.
- **Busca por significado:** o agente acha o código pelo que ele faz ("onde calcula o frete"), com um modelo que roda no seu PC.
- **Voz:** fale com Ctrl+Alt+Espaço e ouça as respostas. O Whisper transcreve no seu PC, sem internet. A leitura usa a voz do Windows ou a do Gemini.
- **Ferramentas de fora (MCP):** Context7, Playwright, Notion, Linear, Sentry ou o servidor que você quiser. O agente pede licença antes de usar cada ferramenta.
- **Revisor de pull request:** aponta problemas no código e só publica no GitHub os comentários que você escolher.
- **Sua IA, a que você tiver:** a nuvem vem primeiro e o Ollama é opcional. OpenCode Go, Gemini, Z.ai, OpenRouter, Anthropic, OpenAI, xAI, DeepSeek, Mistral ou qualquer API compatível.
- **Linguagens:** React, Node, TypeScript, PHP e Laravel prontos. Vue, Python, Go, Java, C#, Rust e outras completas com um clique.
- **Atalhos do PhpStorm ou do VS Code.** Ctrl+B vai para a função; Shift duas vezes busca em tudo.

## Seus dados

- Antes de enviar código de um projeto para a nuvem, o Venom pergunta.
- As chaves ficam no cofre do Windows e nunca chegam ao agente, ao terminal ou aos arquivos.
- Escreveu uma senha no pedido? O Venom avisa antes de enviar e pode guardar no `.env`, sem mandar o valor.
- Arquivos `.env`, chaves e certificados ficam de fora do que o agente lê e do que vai para o Git.
- Isso evita acidentes, mas não é um isolamento completo: um comando que você aprova roda com as suas permissões.

<p align="center"><img src="imagens/senha.png" width="560" alt="O Venom avisa que há uma senha no pedido e oferece guardar no .env"></p>

## Ajudar

Achou um problema? [Abra um bug](https://github.com/Five-Solucoes/venom/issues/new/choose). Quer mudar o código? Leia o [guia para contribuir](CONTRIBUTING.md). Falha de segurança: [conte em particular](SECURITY.md).

## Licença

O código do Venom pertence à Five Soluções, com todos os direitos reservados. Você pode ler e propor mudanças; para usar em outro produto, peça antes. O programa é montado sobre o [VSCodium](https://github.com/VSCodium/vscodium) (MIT) e o agente Pi (MIT), que mantêm as próprias licenças.

Veja a [documentação completa](extensao/docs/README.md).
