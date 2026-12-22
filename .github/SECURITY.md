# Política de segurança

## Versões suportadas

Apenas a versão publicada na branch `main` recebe correções de segurança.

## Como relatar uma vulnerabilidade

Não abra uma issue pública para relatar uma vulnerabilidade. Use o recurso
privado **Report a vulnerability** na aba **Security** deste repositório ou envie
um relatório pelos canais privados disponíveis no GitHub.

Inclua, quando possível:

- descrição e impacto;
- passos para reproduzir;
- versão ou commit afetado;
- evidência mínima, sem credenciais reais;
- sugestão de correção, se houver.

O projeto é um servidor MCP local. Nunca inclua chaves do Zernio, arquivos de
`.local/` ou dados pessoais nos relatórios.

## Escopo

O escopo inclui o código em `src/`, os workflows de GitHub Actions e a cadeia de
dependências usada para instalar e testar o servidor. O comportamento do
LinkedIn ou do Zernio fora deste repositório deve ser reportado aos respectivos
fornecedores.
