# Skills, hooks e automações

## Skills

São instruções prontas. No chat, digite `/` e escolha: `/revisar`, `/testes src/frete.js`, `/explicar`, `/limpar`, `/interface`.

Para criar a sua, abra Configurações > Skills e hooks. Uma skill é uma pasta com um arquivo `SKILL.md`:

```md
---
name: nova-tela
description: Cria uma tela nova seguindo o padrão do projeto
---

1. Copie a estrutura de src/telas/exemplo.
2. Registre a rota em src/rotas.js.
3. Rode npm test.
```

| Pasta | Vale para |
| --- | --- |
| `.venom/skills`, `.agents/skills` ou `.claude/skills` | O projeto |
| `.venom/skills`, na sua pasta de usuário | Todos os projetos |

O agente também usa uma skill por conta própria quando a descrição combina com a tarefa.

## Hooks

Comandos que rodam sozinhos depois do agente. Eles ficam em `.venom/hooks.json`:

- **Depois de editar:** roda antes dos testes. `{arquivo}` vira cada arquivo alterado, por exemplo `npx prettier --write {arquivo}`. Para rodar só em alguns tipos, use `{arquivo:js,ts}`.
- **Ao terminar:** roda quando a tarefa acaba com alterações.

Um hook que veio com o projeto só roda depois que você liberar. Se o comando mudar, o Venom pede de novo. O agente não consegue alterar esse arquivo.

## Automações

São pedidos com hora marcada, por exemplo: "de segunda a sexta, às 9h, leia os commits de ontem e diga se algo parece quebrado".

- Rodam com o Venom aberto. Se ele abrir até uma hora depois do horário, a automação ainda roda.
- **Só analisar** lê o projeto e escreve um relatório. **Editar em uma cópia** deixa as mudanças separadas para você conferir.
- O projeto precisa estar liberado para a nuvem com "Sempre neste projeto".
- Usam a cota da sua assinatura. Um provedor pago por uso nunca é usado.

[Voltar](README.md)
