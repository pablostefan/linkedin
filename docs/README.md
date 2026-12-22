# Documentação do LinkedIn Publishing MCP

| Objetivo | Documento |
|:---------|:----------|
| Instalar e conectar o servidor | [README do projeto](../README.md) |
| Entender os módulos e o protocolo | [Arquitetura](architecture.md) |
| Migrar do workflow anterior | [Migração para MCP](guides/migration.md) |
| Publicar, aprovar e recuperar falhas | [Publicação](guides/publishing.md) |
| Criar menções clicáveis | [Menções](guides/mentions.md) |
| Consultar pesquisa histórica | [Ecossistema LinkedIn MCP](research/linkedin-mcp-ecosystem.md) |
| Consultar o plano anterior do Telegram | [Plano arquivado](archive/telegram-bot-integration/README.md) |
| Consultar a política | [Privacidade](legal/privacy-policy.html) |
| Desenvolver o servidor | [AGENTS.md](../AGENTS.md) |

## Organização

- `guides/`: instruções de uso do MCP e migração.
- `architecture.md`: implementação atual.
- `research/`: levantamentos gerais com data e contexto.
- `archive/`: planos superados, preservados para consulta histórica.
- `legal/`: documentos públicos. `privacy-policy.html` na raiz mantém o redirecionamento antigo.

As instruções editoriais executáveis pelo modelo do cliente ficam em
[src/prompts/](../src/prompts/), registradas como prompts MCP. Não são configurações
de agentes específicas de um aplicativo.
