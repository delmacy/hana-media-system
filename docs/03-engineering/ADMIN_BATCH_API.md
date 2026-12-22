# API administrativa de cadastro e indexação em lote

Referências: [Media Architecture](MEDIA_ARCHITECTURE.md),
[ADM-CATALOG-004](../05-planning/backlog/WORKSPACE_DASHBOARD_BATCH.md).

## Autorização e limites

Chamadas diretas ao NestJS: `Authorization: Bearer <sessão administrativa>` e
`Content-Type: application/json`. Exige sessão ativa `admin` e concessão SQL
`catalog_editor`; credenciais Bunny nunca são enviadas pelo cliente. Em ambientes
reais use HTTPS. A API precisa estar habilitada por `HANA_ADMIN_CATALOG_ENABLED=1`.
O BFF do navegador não expõe esses lotes; automação usa a API diretamente.

- `POST /api/v1/admin/catalog/universes/batch`
- `POST /api/v1/admin/catalog/works/batch`

Ambos recebem `{ "schemaVersion": 1, "items": [...] }`, de 1 a 50 itens, até 1 MiB.
Processamento síncrono e sequencial, resultado individual na ordem de entrada.
HTTP 201 significa lote processado, **não que todos os itens deram certo**:
verifique `completed`, `failed` e `results[].status`. Um manifesto inválido no
nível superior recebe 400 sem iniciar itens; falha de um item não desfaz os outros.
Resultados incluem `index` (base zero), `id`, `stage`, e, em falha, `httpStatus`
e `message`. Etapas: universe, work, membership, media.

## Criar workspaces

```json
{
  "schemaVersion": 1,
  "items": [
    {"id":"00000000-0000-4000-8000-000000000201","name":"Doramas","themeKey":"doramas"},
    {"id":"00000000-0000-4000-8000-000000000202","name":"Animes","themeKey":"animes"}
  ]
}
```

IDs acima são ilustrativos. Gere UUIDs próprios e salve o manifesto antes de enviar.
Temas disponíveis: default, doramas, animes, donghua, mangas, minidramas. Nomes livres.
Criação individual também aceita themeKey e registra automaticamente o motivo na
auditoria quando reason é omitido. Universos permanecem privados, sem publicação.

## Cadastrar obras e indexar vídeos existentes

```json
{
  "schemaVersion": 1,
  "items": [{
    "id": "00000000-0000-4000-8000-000000000301",
    "title": "Título autorizado",
    "workType": "Documentário",
    "genres": ["História"],
    "summary": "Sinopse editorial",
    "country": "Coreia do Sul",
    "universeId": "00000000-0000-4000-8000-000000000201",
    "media": [{
      "id": "00000000-0000-4000-8000-000000000401",
      "categoryId": "00000000-0000-4000-8000-000000000501",
      "title": "Filme principal",
      "libraryId": "12345",
      "videoId": "00000000-0000-4000-8000-000000000601"
    }]
  }]
}
```

`universeId` é opcional. `media` é opcional, até 50 referências por obra.
`categoryId` precisa ser uma categoria de vídeo existente (criada pela árvore ou
`POST /api/v1/admin/catalog/categories`). Não há categoria definitiva de filme
ou episódio: o operador escolhe o nome. Obra preserva tipo e gêneros independentes.
Nesta operação as mídias são ligadas à obra; temporadas/episódios continuam nos
endpoints específicos documentados na ficha persistente.

Não use URL de reprodução como identidade. `libraryId` é o namespace numérico
Bunny Stream e `videoId` é seu GUID. O registro fica com provider `bunny-stream`,
status `registered`, `is_active=false`. A árvore mostra a referência e a validação
pendente. Não há consulta ao Bunny neste endpoint, nem promessa de que o vídeo
existe ou está processado. Não publica, não modifica direitos e não libera playback.
Uploads locais são recusados para referências Bunny para evitar misturar providers.

## Repetição, conflitos e recuperação

Reenvie o mesmo manifesto com **os mesmos UUIDs e valores**. Criações já concluídas
com conteúdo idêntico e revisão inicial são aceitas; vínculos e referências não
são duplicados. IDs com conteúdo diferente, revisão editorial posterior, mídia
arquivada ou referência Bunny usada em outro asset retornam conflito. O endpoint
é de criação/indexação, não de atualização em massa de obras existentes.

Não há transação entre PostgreSQL e Neo4j. Se uma etapa falhar, a obra ou vínculos
anteriores podem estar salvos; `stage` informa onde retomar. Reenviar o mesmo item
repete as etapas idempotentes. Após timeout/reinício, o manifesto do operador é a
fonte para retomar; não existe job em background nem histórico de lote separado.
Cada criação mantém auditoria e outbox existentes. Não inferir episódio, direito
ou publicação pelo nome de arquivo. Para 50 obras, envie 50 itens; para mais,
divida em lotes e guarde os resultados antes de reenviar falhas.

## Bunny e upload

HANA indexa as fichas e referências; Bunny Stream recebe/entrega os bytes de vídeo.
Bunny Storage/CDN para imagens/objetos permanece uma integração separada a homologar.
Esta API implementa **indexação** de referências já existentes. Upload direto TUS,
autorização temporária, reconciliação de processamento e integração real precisam
do adaptador e da biblioteca de staging configurados; não são simulados como prontos.


No modo operacional (`HANA_OPERATIONS_ENABLED=1`), os lotes exigem sessão
administrativa com prova MFA recente e grant `catalog:write`. Uma sessão legada
com `catalog_editor`, sem prova operacional, não autoriza escrita nesse modo.
Consulte [configuração de identidade](../04-infrastructure/IDENTIDADE_CANAIS.md).

## Bibliotecas e coleções da obra (ADM-CATALOG-005)

Configure duas bibliotecas Stream distintas: **HANA — Produção** (`production`)
e **HANA — Testes** (`test`). Cada obra pode ter uma coleção em cada ambiente.
Universos, tipo da obra, gêneros e árvore de temporadas/mídias permanecem no HANA.
Bibliotecas não representam universos ou categorias de conteúdo.

- `PUT /api/v1/admin/catalog/bunny/libraries/:environment` recebe
  `{ "libraryId": "12345", "revision": 1, "reason": "Configurar biblioteca" }`.
- `PUT /api/v1/admin/catalog/works/:id/bunny/:environment` recebe
  `{ "collectionId": "00000000-0000-4000-8000-000000000601", "revision": 1,
  "reason": "Vincular coleção da obra" }`.

IDs ilustrativos: use os IDs das bibliotecas/coleções criadas na conta Bunny.
Não enviar chaves de API ou URLs. Nenhuma chamada externa é feita; a interface
exibe **verificação no Bunny pendente**. Registrar vínculo não importa, move,
publica ou libera os vídeos, nem muda referências de mídia já cadastradas.
O botão **Sincronizar vídeos** da ficha consulta a coleção pela API oficial do Bunny
(`GET /library/{libraryId}/videos?collection={collectionId}`) e mostra os resultados
sem alterar a árvore de temporadas, episódios ou mídias do HANA. A chave fica apenas
no processo da API e deve ser fornecida por `HANA_BUNNY_API_KEY_PRODUCTION` e/ou
`HANA_BUNNY_API_KEY_TEST`; nunca é enviada ao navegador. A URL padrão é
`https://video.bunnycdn.com`. `HANA_BUNNY_API_BASE_URL` só deve ser usado em testes
controlados (em produção a API rejeita URL sem HTTPS). Sem chave, a consulta retorna
503 de forma explícita; não há fallback para chamadas diretas do cliente.

Revisão é a próxima versão esperada: primeira1, depois2 etc. Conflito409 preserva
o cadastro existente; releia a ficha antes de reenviar. Para desvincular envie
`collectionId: null` com a próxima revisão e motivo. O registro da revisão fica
preservado, impedindo uma gravação antiga de recriar o vínculo silenciosamente.
Só é possível substituir a biblioteca se todas suas coleções estiverem desvinculadas.
Uma biblioteca não pode ocupar os dois ambientes; uma coleção, dentro da mesma
biblioteca, não pode pertencer a duas obras. O HANA não altera nem apaga o Bunny.

Leitura pelo documento administrativo: `bunnyLibraries` contém ambiente, libraryId
e revision; cada obra inclui `bunnyCollections` com ambiente, collectionId e revision.
O navegador usa as mesmas rotas sem o prefixo `/v1` pelo BFF, com cookie e checagem
de origem. Permissões administrativas/MFA e auditoria SQL são as mesmas do catálogo.
Migração24 aditiva; nenhuma migração anterior é alterada.

Amostra grátis por episódios é evolução separada: selecionar episódios da própria
obra para degustação, sem duplicar arquivos ou criar outra biblioteca. Ainda não
implementada; identidade obrigatória/opcional, janela e território precisam de
política antes de alterar a autorização de reprodução.

## Gateway de acervos gratuitos

O gateway administrativo de descoberta usa fontes allowlisted e retorna somente
metadados para revisão editorial. A primeira fonte é o Internet Archive:

`GET /api/v1/admin/catalog/gateway/internet-archive/search?q=...&page=1&rows=20`

O BFF expõe a mesma rota sob `/api/admin/catalog/gateway/internet-archive/search`.
O servidor restringe a consulta a filmes/vídeos da API oficial do Archive, aplica
timeout e limite de paginação, e classifica cada resultado como `public-domain`,
`creative-commons` ou `unknown`. Só os dois primeiros recebem `importable: true`;
direitos desconhecidos exigem revisão e não podem virar mídia publicada. O gateway
não baixa, hospeda, faz proxy de vídeo nem autoriza playback. URLs arbitrárias,
redirecionamentos de origem e fontes não registradas são rejeitados. Em produção,
é necessário habilitar explicitamente `HANA_FREE_MEDIA_GATEWAY_ENABLED=1`; testes
usam fetch sintético e não acessam provedores externos.

Para páginas autorizadas, `GET /api/v1/admin/catalog/gateway/web/inspect?url=...`
exige `HANA_DISCOVERY_ALLOWED_HOSTS`, verifica `robots.txt` e extrai título,
descrição, licença e referências `<video>` sem baixar o arquivo. Para Telegram,
`POST /api/v1/admin/catalog/gateway/telegram/update` aceita apenas `channel_post`
entregue pelo webhook oficial, valida `X-Telegram-Bot-Api-Secret-Token` e restringe
IDs por `HANA_TELEGRAM_ALLOWED_CHAT_IDS`. A extensão do operador pode gerar um
manifesto/export local, mas o sistema não captura cookies, sessões, tokens ou
credenciais da extensão. Postagens sem prova de licença ficam `importable: false`
até a revisão editorial.
