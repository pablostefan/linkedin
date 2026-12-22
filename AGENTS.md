# Desenvolvimento do LinkedIn Publishing MCP

Este projeto é um servidor MCP local, de uso pessoal, para publicação assistida no
LinkedIn. O MCP é a interface do produto. Não há CLI próprio para operar posts nem
agentes específicos de editor como interface alternativa.

## Estrutura

- `src/index.js`: processo MCP stdio.
- `src/server.js`: ferramentas, recursos e aprovação humana.
- `src/prompts/`: workflow e papéis editoriais portáveis, executados pelo modelo do cliente.
- `src/services/`: publicação e sincronização.
- `src/storage/`: rascunhos, preparações, histórico e proteção de concorrência.
- `src/integrations/zernio.js`: integração com Zernio CLI e resolução de menções.
- `docs/README.md`: índice da documentação.

## Regras

- Comunicar em português por padrão.
- O usuário tem a decisão final sobre o conteúdo.
- Nunca executar publicação real durante testes ou tarefas de manutenção.
- `publish_confirm` exige aprovação humana da preparação exata por elicitation.
  Sem suporte do cliente, falhar sem publicar. Não criar flags de bypass nem aceitar
  declarações de aprovação produzidas pelo modelo como prova de consentimento.
- `draft_delete` também pede aprovação e verifica se o rascunho mudou desde a revisão.
- Publicação e upload passam pelo Zernio CLI. Não substituir por POST direto de posts.
- Nunca emitir logs em stdout do processo MCP.
- Testes usam diretórios temporários e simulação do Zernio. Rodar `npm test` após
  mudanças de código. Preservar testes de protocolo, concorrência e aprovação.
- Não versionar credenciais ou `.local/`.
- Os prompts editoriais são instruções para o cliente, não agentes autônomos do servidor.
- Preservar trabalhos locais não relacionados. Planos arquivados não descrevem a implementação atual.
