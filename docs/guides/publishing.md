# Publicação e recuperação

Use `publish_prepare`, revise o conteúdo exato e chame `publish_confirm`. O servidor
solicita aprovação humana por elicitation no cliente antes de enviar. Sem suporte
a formulários, a operação é recusada. O cliente não deve autoaprovar o formulário.

## Texto, links e imagens

- Atualizar somente o texto de um rascunho preserva o anexo. Atualizações parciais
  de imagem ou artigo preservam os campos não informados. Pela API local,
  `postOptions: null` remove as opções explicitamente.
- Um post de artigo inclui sua URL no texto preparado. Título, descrição e miniatura
  personalizados ficam no registro local: o CLI Zernio instalado não os envia.
  A renderização da prévia depende do LinkedIn e da página de destino.
- O caminho de imagem é resolvido e o conteúdo verificado no `publish_prepare`. Se a imagem
  mudar, é necessário preparar novamente. Na confirmação, `media:upload` fornece
  a URL pública enviada a `posts:create`. O texto alternativo é armazenado localmente,
  mas não é enviado pelo CLI instalado; essa limitação aparece em `warnings`.
- A conta de destino é armazenada na preparação. Alterar `ZERNIO_ACCOUNT_ID` depois
  de preparar não muda o destino daquele envio.
- Agendamentos exigem uma data futura ISO 8601 com offset ou `Z`, e um timezone
  válido quando informado. Preparações antigas com imagem/artigo precisam ser refeitas
  para mostrar o conteúdo e as limitações atuais.

## Estados da tentativa

Chame `publish_get` com `{"confirmationId":"<uuid>"}`.

| Estado | Significado e ação |
|:-------|:-------------------|
| `prepared` | Aguarda confirmação; pode expirar |
| `publishing` | Confirmação reservada; envio em andamento ou processo interrompido. Verifique o Zernio antes de tentar novamente |
| `published` | O Zernio respondeu com sucesso ao envio imediato; a resposta fica em `result` |
| `scheduled` | O Zernio respondeu ao agendamento; consulte data e resposta |
| `failed` | Falha anterior à chamada de criação do post, por exemplo no upload. Corrija e prepare novamente |
| `uncertain` | A chamada de criação falhou ou retornou resposta inválida; o post pode ter sido recebido. Verifique o Zernio antes de preparar outro envio |

O estado local registra a interação com o Zernio, não substitui a verificação do
resultado final na plataforma. Não há reenvio automático de uma confirmação usada.
Se o histórico não puder ser gravado depois de uma resposta, `publish_get` preserva
essa resposta em `result`. Evite reenviar o post para resolver apenas um erro local.

## Persistência e concorrência

Rascunhos e preparações usam escrita por arquivo temporário seguido de rename.
Um diretório `.lock` protege cada operação de leitura e alteração entre processos.
Arquivos inválidos interrompem a operação; não são substituídos por um estado vazio.

Se um processo for encerrado abruptamente, o `.lock` pode permanecer. Nesse caso,
confirme que nenhum comando está escrevendo naquele arquivo antes de remover apenas
o diretório de lock indicado no erro. O timeout nunca toma o lock de outro processo.
Preparações e resultados são mantidos para consulta, inclusive após a expiração.

## Testes

```bash
npm test
```

A suíte usa dados temporários e um adaptador simulado. Cobre atualização de rascunhos,
validação de ferramentas, concorrência entre processos, persistência após reinício, agendamento,
upload, falhas de envio e recuperação da resposta quando o histórico falha.
Não executa publicações reais.
