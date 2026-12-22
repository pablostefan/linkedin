# LinkedIn Publishing MCP

Siga [AGENTS.md](../AGENTS.md) para desenvolver este servidor MCP.
A entrada é `src/index.js`; ferramentas e recursos são registrados em `src/server.js`.
Os prompts editoriais estão em `src/prompts/` e são executados pelo modelo do cliente.

Use `npm test` com Zernio simulado. Não publique posts para validar alterações.
Nunca escreva logs em stdout nem contorne a aprovação humana de `publish_confirm`.
Consulte [docs/README.md](../docs/README.md) para arquitetura e contratos do produto.
