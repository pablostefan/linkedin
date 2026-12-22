# LinkedIn Publishing MCP

Servidor MCP pessoal para planejar, pesquisar, redigir, revisar, salvar e publicar
posts no LinkedIn. O produto é o MCP: o aplicativo conectado fornece o modelo e a
interface de conversa; o servidor oferece prompts editoriais, recursos e ferramentas.
A integração de publicação continua sendo feita pelo Zernio CLI.

## Instalação

Requisitos: Node.js 18 ou superior, npm e Zernio CLI configurado para a sua conta.

```bash
npm ci
```

O SDK MCP está fixado na linha 1.x para manter o suporte a Node 18. As credenciais
permanecem na configuração local do Zernio ou em `ZERNIO_API_KEY`; não são enviadas
como parâmetros de ferramentas.

## Conectar a um cliente MCP

Configure um servidor local `stdio` no cliente. Exemplo genérico; a chave externa
do arquivo de configuração varia conforme o aplicativo:

```json
{
  "mcpServers": {
    "linkedin": {
      "command": "node",
      "args": ["/caminho/absoluto/linkedin/src/index.js"],
      "env": {
        "LOCAL_DATA_DIR": "/caminho/absoluto/linkedin/.local/linkedin"
      }
    }
  }
}
```

No Mac deste projeto, a entrada é `/Users/pablostefan/GitHub/linkedin/src/index.js`.
Use o caminho absoluto do Node se o aplicativo não herdar seu PATH; o Zernio
precisa estar acessível no ambiente do processo. A entrada também está registrada
como binário npm `linkedin-publishing-mcp`.

`npm start` inicia o servidor e aguarda mensagens MCP. Não é um terminal interativo
nem um servidor HTTP. O transporte usa `stdout` exclusivamente para mensagens MCP;
logs e diagnósticos vão para `stderr`.

**Publicar e excluir rascunhos exige um cliente com elicitation de formulário.**
Sem esse recurso, consultas, redação, rascunhos e preparação continuam disponíveis,
mas o servidor recusa essas duas ações. Um argumento `confirmed: true` vindo do
modelo não autoriza publicação. O cliente precisa apresentar o formulário à pessoa
real e devolver sua resposta, sem autoaprovação.

## Ferramentas

| Grupo | Ferramentas |
|:------|:------------|
| Conexão | `linkedin_status` |
| Rascunhos | `draft_create`, `draft_update`, `draft_list`, `draft_get`, `draft_delete` |
| Publicação | `publish_prepare`, `publish_confirm`, `publish_get` |
| Consulta | `history_list`, `analytics_get` |
| Contexto editorial | `posts_sync`, `mention_resolve` |

As entradas são validadas. Resultados bem-sucedidos têm `structuredContent.result`
e uma representação JSON em texto. Falhas de operação retornam `isError: true`,
com `code` e `message` no conteúdo textual.

## Prompts e recursos

Os seis prompts são `linkedin_workflow`, `linkedin_planner`, `linkedin_editor`,
`linkedin_critic`, `linkedin_researcher` e `linkedin_drafts`. Cada um recebe um
argumento textual `context`. São instruções para o modelo do cliente: o servidor
não contém um LLM nem executa subagentes próprios. A pesquisa web usa ferramentas
do cliente ou fontes fornecidas pelo usuário; não há um motor de busca embutido.

Recursos disponíveis:

- `linkedin://posts/published`: cache editorial, atualizado por `posts_sync`.
- `linkedin://guides/mentions`: regras de menções clicáveis.
- `linkedin://guides/publishing`: publicação, mídia, estados e recuperação.

## Fluxo de publicação

1. Aplicar os prompts de planejamento, pesquisa, edição e crítica conforme o pedido.
2. Resolver menções, salvar com `draft_create` e revisar com `draft_get`.
3. Chamar `publish_prepare` com `draftId` ou conteúdo. Conferir texto, conta, mídia,
   horário e limitações indicadas na preparação.
4. Chamar `publish_confirm` com `confirmationId`. O servidor solicita aprovação
   humana dessa preparação pelo cliente antes de publicar.
5. Consultar `publish_get` e `history_list`. Um resultado incerto nunca é reenviado
   automaticamente.

Links são incluídos no texto antes da aprovação. Imagens locais são verificadas e
fazem upload pelo Zernio. Metadados personalizados de prévia e texto alternativo
não são enviados pelo CLI instalado; a preparação informa essa limitação.

## Dados e configuração

O diretório padrão é `.local/linkedin/`, ignorado pelo Git. Os arquivos existentes
de rascunhos, preparações, histórico e cache continuam sendo utilizados.

| Variável | Uso |
|:---------|:----|
| `LOCAL_DATA_DIR` | Diretório dos dados locais |
| `ZERNIO_ACCOUNT_ID` | Conta Zernio; preserva o padrão anterior se omitida |
| `PUBLISH_INTENT_TTL_MS` | Prazo positivo de confirmação; padrão de dez minutos |
| `ZERNIO_API_KEY` | Chave opcional para resolver menções; fallback na configuração do Zernio |

## Desenvolvimento

```bash
npm test
```

Os testes cobrem serviços e protocolo MCP: descoberta, ferramentas, prompts,
recursos, aprovação humana, recusas, concorrência e reinício de processos stdio.
O Zernio é simulado; nenhum teste publica no LinkedIn.

Veja o [índice da documentação](docs/README.md), a [arquitetura](docs/architecture.md)
e a [migração para MCP](docs/guides/migration.md).
