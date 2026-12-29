# Permissões e privacidade

## O que vai para a nuvem

O pedido e os arquivos que o agente ler. O Venom pergunta antes, com o nome da empresa. Em "Sempre neste projeto", ele para de perguntar naquele projeto. Você desfaz isso em Configurações > Agente.

O `.env` e os arquivos de chave não são lidos nem enviados.

## Esconder arquivos

Crie um `.venomignore` na raiz do projeto, com uma regra por linha, como no `.gitignore`:

```
clientes/
*.csv
config/producao.*
!config/producao.exemplo.php
```

O agente, a busca e o Tab não leem o que estiver aí. Estes limites continuam:

- O agente ainda pode ver o **nome** dos arquivos.
- Um comando que você aprovar pode abrir qualquer arquivo. Leia antes de aprovar.
- O `Ctrl+K` funciona no arquivo que você mesmo abriu.

## Certificados e chaves

Arraste um `.pfx`, `.p12`, `.pem` ou `.key` para a tela, e ele entra na pasta `anexos` do projeto. O agente fica sabendo só o caminho: o conteúdo não é lido nem enviado. O Venom também acrescenta o tipo do arquivo ao `.gitignore`.

## Senha escrita no chat

Se você escrever uma senha ou chave no pedido, o Venom percebe antes de enviar para a nuvem e pergunta:

- **Guardar no .env e enviar:** o valor fica no `.env` do projeto e o agente recebe só o nome, como `SSH_PASSWORD`. O Venom também garante que o `.env` fique fora do Git.
- **Enviar sem a senha:** o valor sai do texto.
- **Voltar e editar:** o pedido volta para a caixa.
- **Enviar com a senha:** vai como você escreveu.

Ele reconhece os jeitos mais comuns de escrever, não todos. Uma senha que esteja em outro arquivo do projeto ainda pode ser lida. Para desligar o aviso: Configurações > Permissões.

## Arquivos de fora do projeto

O que você arrasta para a tela do Venom é copiado para o projeto, sem pergunta. Se você abrir no editor um arquivo de fora do projeto, o Venom pergunta se você confia nele. Para abrir direto, mude em Configurações > Geral.

## Ler sites

O agente lê páginas públicas da internet sem perguntar. Ele só busca o texto: não preenche formulário, não faz login e não abre endereços da sua rede. O endereço é recusado se tiver um segredo do projeto ou for comprido demais, para não levar código para fora.

## Ler outros projetos

O agente pode consultar outro projeto do seu computador. Escreva o caminho da pasta no pedido, por exemplo `C:\dev\loja`, e ele lê, avisando na conversa. Para o Venom perguntar antes, ligue "Perguntar antes de ler outro projeto" em Configurações > Permissões. Aí **Permitir** vale para a conversa e **Sempre, neste projeto** guarda a escolha.

- O que ele ler vai para a IA junto com o pedido.
- É só leitura. O agente não cria nem altera arquivos lá com as ferramentas dele. Um comando que você aprovar pode, então leia antes.
- O `.env`, as chaves e o `.venomignore` do outro projeto continuam valendo.
- O Venom não libera o disco inteiro, a sua pasta de usuário nem as pastas do Windows.
- Para tirar: Configurações > Permissões > Neste projeto.

## Comandos

No modo **Agente**, os comandos do dia a dia rodam sem perguntar, dentro da pasta do projeto: instalar dependências, compilar, testar, subir o projeto, criar pastas e apagar pastas geradas, como `node_modules` e `dist`. Ele também envia pedidos de teste ao servidor local que ele mesmo abriu e cria as tabelas quando o Prisma usa SQLite, que é um arquivo no projeto. Instalar dependências baixa e pode executar código dos pacotes, como quando você roda no terminal.

Sempre perguntam, mesmo com a revisão automática: publicar, `git push` e `git commit`, mexer no banco, apagar arquivos seus, instalar no computador inteiro, acessar endereços da internet e tudo que sai da pasta do projeto. Se um `.env` do projeto indicar produção ou um banco fora do seu PC, subir o servidor e enviar pedidos a ele também perguntam. Um script do `package.json` que faça uma dessas coisas também pergunta.

Exceção: se você pediu o deploy na mensagem ("faça o deploy", "suba o site"), o script de deploy do próprio projeto roda sem outra pergunta.

Na pergunta, **Sempre** libera aquele tipo de comando no projeto, por exemplo `docker compose up *`.

Em Configurações > Permissões:

- **Execução automática:**
  - **Revisão automática:** o dia a dia roda direto, e uma IA rápida da nuvem que a tarefa já usa confere os outros comandos. Ela recebe o comando e o seu pedido. Se achar que precisa de você, o Venom pergunta e mostra o motivo. A IA pode errar: isto evita interrupções, não é uma barreira de segurança.
  - **Só o dia a dia:** o resto pergunta.
  - **Perguntar:** pergunta antes de cada comando.
- **Perguntar antes de apagar um arquivo:** apagar pastas sempre pergunta.
- **Rodar sem perguntar:** por exemplo `npm run dev` ou `php artisan route:list *`. O `*` só vale no fim. O Venom recusa linhas que liberariam qualquer coisa, como `node *`.
- **Nunca rodar:** por exemplo `npm publish`. Vale mais que qualquer liberação.

Sempre bloqueados: apagar em massa, push forçado, apagar o banco e mexer no `.env`.

Isso evita acidentes, mas não é um isolamento completo do computador. Só confie em projetos que você conhece.

## Avisos

Quando o agente precisa de você ou termina, e o Venom não está na frente, aparece um aviso do Windows. O clique abre a conversa. Desligue em Configurações > Geral.

[Voltar](README.md)
