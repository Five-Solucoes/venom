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

## Comandos

Em Configurações > Permissões:

- **Rodar sem perguntar:** por exemplo `npm run dev` ou `php artisan route:list *`. O `*` só vale no fim. O Venom recusa linhas que liberariam qualquer coisa, como `node *`.
- **Nunca rodar:** por exemplo `npm publish`. Vale mais que qualquer liberação.

Sempre bloqueados: apagar em massa, push forçado, apagar o banco e mexer no `.env`.

Isso evita acidentes, mas não é um isolamento completo do computador. Só confie em projetos que você conhece.

[Voltar](README.md)
