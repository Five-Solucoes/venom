# Agentes

A tela de agentes é a primeira aba e fica fixa. O botão no canto de baixo, ou `Ctrl+Alt+A`, vai e volta do editor. Os agentes continuam trabalhando enquanto você está no código.

## Conversas

- Até 4 agentes trabalham ao mesmo tempo, em projetos diferentes ou no mesmo.
- O ponto ao lado da conversa mostra o estado: girando, está trabalhando; amarelo, espera você; verde, terminou e você ainda não viu.
- O botão de filtro, ao lado da busca, mostra só as não lidas, as que trabalham, as que esperam você ou as arquivadas. Também agrupa por data.
- A busca olha o título e, a partir de 3 letras, também o texto das conversas de todos os projetos.
- Passe o mouse na conversa para renomear, arquivar ou apagar. Apagar manda para a lixeira.

A tela de agentes fica em uma janela só. Se você pedir a tela em outra janela do Venom, ele traz para a frente a que já está aberta, no projeto certo. Com um agente trabalhando, o Venom confirma antes de fechar a janela. Se fechar mesmo assim, a conversa fica guardada e dá para continuar de onde parou.

## Anexos

Arraste arquivos para qualquer lugar da tela, cole ou clique em **+**.

- **Imagem:** vai junto com o pedido.
- **PDF e Word (.docx):** o texto é extraído no seu PC e vai junto. PDF escaneado não tem texto; mande um print da página.
- **Outros tipos:** o agente recebe o caminho e abre se precisar.

Os arquivos ficam na pasta `anexos` do projeto. Se você soltar na coluna da direita, eles vão para a raiz.

## Modos

| Modo | O que faz |
| --- | --- |
| Agente | Edita e testa sozinho. Você decide no fim |
| Editar | Edita direto e pergunta antes de rodar comandos |
| Perguntar | Pergunta antes de cada alteração |
| Só leitura | Responde sem mudar nada |

## Planejar antes

Aperte `Shift+Tab` na caixa de texto. O agente estuda o projeto, tira dúvidas e entrega um plano para você ajustar antes de começar.

## Cópia de trabalho

Em **Trabalhar em uma cópia**, o agente mexe em uma cópia do projeto feita pelo Git. Se gostar, clique em Trazer para o projeto. A cópia parte do último commit.

Para apagar as antigas, abra Configurações > Agente > Cópias de trabalho e clique em Limpar as prontas. O Venom só remove as que não têm alteração sem commit nem commit por trazer, e mostra a lista antes.

## Telas bonitas

Quando o pedido mexe em tela, o Venom junta um guia de interface: componentes modernos, cores e espaços consistentes, estados de carregando, vazio e erro, celular e acessibilidade. Se o projeto já tem um padrão visual, ele segue o que existe.

Ao testar uma página, um modelo com visão olha a foto, dá uma nota e aponta o que consertar, em até 10 fotos por tarefa. O agente corrige e abre de novo. Você desliga isso em Configurações > Agente. Para melhorar uma tela que já existe, use `/interface` e diga qual.

[Voltar](README.md)
