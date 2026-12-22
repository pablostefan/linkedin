# Arquitetura do MCP

O produto é um servidor MCP stdio, local e pessoal. O aplicativo cliente inicia o
processo Node, fornece o modelo de linguagem e apresenta a conversa e os formulários
de aprovação. O servidor oferece todo o workflow por ferramentas, prompts e recursos.

| Módulo | Responsabilidade |
|:-------|:-----------------|
| [src/index.js](../src/index.js) | Entrada executável e transporte stdio |
| [src/server.js](../src/server.js) | Ferramentas com schemas, recursos e elicitation de aprovação |
| [src/prompts/](../src/prompts/) | Workflow, planejamento, pesquisa, edição, crítica e operações |
| [src/services/publishing.js](../src/services/publishing.js) | Preparação, verificação de mídia, envio e registro de resultados |
| [src/services/posts-sync.js](../src/services/posts-sync.js) | Sincronização paginada do cache editorial |
| [src/storage/](../src/storage/) | Escrita atômica, locks, rascunhos, preparações e histórico |
| [src/local-state.js](../src/local-state.js) | Composição dos repositórios locais |
| [src/validation/post.js](../src/validation/post.js) | Normalização e atualizações parciais |
| [src/integrations/zernio.js](../src/integrations/zernio.js) | Zernio CLI e API de resolução de menções |
| [src/config.js](../src/config.js) | Caminhos, conta e prazo de confirmação |
| [test/](../test/) | Testes dos serviços, do protocolo e de processos stdio |

## Fluxo

O modelo do cliente aplica os prompts editoriais e chama as ferramentas MCP.
`publish_prepare` cria uma preparação imutável pela interface MCP, contendo texto,
conta, hash da imagem quando aplicável, horário e prazo. `publish_confirm` pede
aprovação humana dessa preparação; após a resposta, o serviço revalida prazo e mídia,
reserva a confirmação sob lock e chama o Zernio.

O resultado remoto é salvo antes do histórico. Estados possíveis: `prepared`,
`publishing`, `published`, `scheduled`, `failed` e `uncertain`. Uma confirmação usada
não gera novo envio. Consulte [publicação e recuperação](guides/publishing.md).

A confiança na aprovação vem do cliente que apresenta elicitation à pessoa real.
O servidor não aceita aprovação em argumentos das ferramentas. Um cliente que
responde automaticamente aos formulários não atende ao contrato de uso deste MCP.

## Dados

`LOCAL_DATA_DIR` configura todos os arquivos. O padrão continua `.local/linkedin/`:

- `drafts.json` e `drafts.backup.json`: rascunhos e backup.
- `publish-intents.json`: preparações, estados, respostas e falhas.
- `publish-history.jsonl`: histórico dos envios.
- `zernio-posts.json`: cache consultável por recurso MCP.

A conta é definida por `ZERNIO_ACCOUNT_ID`, com o padrão anterior preservado.
`PUBLISH_INTENT_TTL_MS` define o prazo, positivo e finito. O campo legado
`zernioOrganizationUrn` permanece no módulo de configuração por compatibilidade de
código, mas não seleciona o destino: o Zernio usa a conta informada em `--accounts`.
Credenciais ficam fora do MCP, na configuração local do Zernio ou no ambiente.

## Limites

O servidor não contém LLM, busca web nem hospedagem HTTP. A redação e a pesquisa
são realizadas pelo modelo e pelas capacidades do cliente. Zernio continua sendo
uma dependência externa para publicação, upload e analytics. O protocolo não remove
as limitações de mídia do CLI instalado.
