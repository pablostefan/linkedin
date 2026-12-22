# Integração Telegram

**Estado: arquivado após a conversão integral para MCP.** O repositório não contém `src/bot/`
nem os scripts de execução do bot descritos no plano.

O objetivo original era permitir a criação, revisão e publicação de posts pelo Telegram,
com IA conversacional e confirmação explícita antes da publicação.

Uma eventual integração Telegram deverá ser redesenhada como cliente deste MCP.
Os requisitos de CLI e agentes nestes arquivos representam o plano anterior.

## Ordem de leitura

1. [PRD](prd.yaml): escopo, critérios de aceitação e decisões registradas.
2. [Plano](plan.yaml): tarefas, dependências e arquivos a criar ou modificar.
3. [Pesquisa](research.yaml): levantamento técnico que fundamentou o planejamento.

Os caminhos de código futuro no plano são entregáveis propostos. O estado
`completed` da pesquisa significa que o levantamento foi concluído, não que o bot
foi implementado. As decisões marcadas como aceitas no PRD pertencem a esta iniciativa.

A pesquisa registra a data de 2025-07-14. Preços, limites, versões e recomendações
foram preservados como material de planejamento e precisam ser revalidados antes
da implementação. Consulte a [arquitetura atual](../../architecture.md) para
entender o que já existe.
