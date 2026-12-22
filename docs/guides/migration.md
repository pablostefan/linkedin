# Migração do workflow local para MCP

A versão 3 transforma o produto inteiro em servidor MCP. Os comandos `linkedin:*`
e as definições de agentes específicas de editor foram substituídos por ferramentas
e prompts. `npm start` inicia o transporte stdio, que deve ser conectado a um cliente.

| Antes | Agora |
|:------|:------|
| `linkedin:status` | `linkedin_status` |
| `linkedin:draft:create/update/list/show/delete` | `draft_create/update/list/get/delete` |
| `linkedin:publish:prepare/confirm/show` | `publish_prepare/confirm/get` |
| `linkedin:history:list` | `history_list` |
| `linkedin:posts:sync` | `posts_sync` |
| `linkedin:analytics` | `analytics_get` |
| `linkedin:mention:resolve` | `mention_resolve` |
| Orquestrador e cinco especialistas de editor | Seis prompts `linkedin_*` portáveis |

Os argumentos deixam de ser flags de shell e passam a objetos JSON. Exemplo:

```json
{
  "content": "Texto do post",
  "postOptions": {
    "image": {"path": "/caminho/imagem.png", "altText": "Descrição local"}
  }
}
```

O exemplo acima é a entrada de `draft_create`. `publish_prepare` aceita `draftId`
ou conteúdo, com `scheduledFor` e `timezone` opcionais. `analytics_get` recebe
`fromDate` e `toDate` explícitos no lugar do atalho CLI `--days`.

Os dados existentes continuam no mesmo diretório. Não é necessário apagar ou
converter rascunhos e histórico. Preparações legadas com mídia precisam ser refeitas
para revisão das opções exatas. A conta padrão foi preservada.

Publicar e excluir rascunhos exigem aprovação por formulário MCP. Um cliente sem
elicitation de formulário pode consultar, redigir, salvar e preparar, mas não
concluir essas ações. Os clientes devem apresentar o formulário à pessoa real.

A pesquisa e a redação continuam dependentes do modelo do cliente e das fontes
disponíveis. Prompts não são subagentes executados pelo servidor. O plano antigo do
Telegram foi [arquivado](../archive/telegram-bot-integration/README.md).
