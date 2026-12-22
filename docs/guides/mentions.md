# Menções de pessoas e empresas

Disponível também no recurso MCP `linkedin://guides/mentions`.

1. Chame `mention_resolve` com a URL do perfil ou da empresa.
2. Copie exatamente o `mentionFormat` retornado para o conteúdo.
3. Salve o conteúdo com `draft_create` ou `draft_update`.
4. Confira com `draft_get` e siga o fluxo `publish_prepare` → aprovação humana → `publish_confirm`.

Exemplo de argumentos para resolver uma empresa:

```json
{"url":"https://www.linkedin.com/company/nome-da-empresa/"}
```

Formatos de referência:

```text
@[Nome Exato](urn:li:person:ID)
@[Empresa](urn:li:organization:ID)
```

Esses exemplos ilustram a sintaxe. Nunca monte nomes ou URNs manualmente: use o
valor da resolução. O nome precisa ser exato, inclusive títulos ou símbolos que
façam parte do perfil. `urn:li:member:ID` não é aceito neste workflow.

Um campo de metadados de menções não cria uma menção clicável. O formato precisa
estar embutido no texto. A resolução usa a API do Zernio; a publicação usa o CLI.
Se houver erro de autenticação, verifique a configuração local do Zernio. Uma menção
renderizada como texto puro pode indicar divergência no nome ou formato.
