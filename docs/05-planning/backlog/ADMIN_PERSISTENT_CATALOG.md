# ADM-CATALOG-002 — Cadastro administrativo persistente

Base: `4d466b14abae5edad803def71ed82ee3d5a95ab7` (árvore administrativa).
Solicitação do proprietário: persistir obras, temporadas, episódios e mídias;
permitir categorias de mídia criadas pelo editor; separar tipo de obra e gêneros.
Referências: ADR-DATA-001, ENT-CAT-009, REL-CAT-004, GOV-MAIN-001.
Componentes afetados: ficha administrativa, explorer de mídias, API Nest e contratos de catálogo.

## Comportamento e escopo

A ficha conserva a árvore de temporadas, episódios e pastas de mídia. A categoria
é criada pelo editor, pode ser renomeada e não depende de uma lista de nomes fixa.
Seu tipo técnico (vídeo, imagem, áudio ou arquivo) define a validação do upload.
Obras têm tipo livre com sugestões e até 20 gêneros distintos. Gêneros são uma
lista estruturada, nunca uma string separada por vírgulas no armazenamento.
A vírgula é apenas o formato de entrada do formulário.

Metadados de obras/temporadas/episódios ficam no Neo4j, com UUID e outbox durável.
Gêneros têm nós compartilhados `Genre` e relações `HAS_GENRE`; a lista na obra é
uma representação de leitura atualizada na mesma transação. PostgreSQL mantém
permissões, categorias operacionais, arquivos e referências de catálogo projetadas
pelo inbox existente. Não há transação distribuída nem autorização via grafo.
A API repete projeções pendentes; mídia só é cadastrada depois da referência SQL.

Arquivos são privados, armazenados fora do diretório público, com nomes aleatórios.
O adaptador local aceita até 64 MiB por arquivo e 2 MiB por imagem PNG/JPEG/WebP.
Cadastro/envio não ativa publicação nem playback. Substituição cria novo objeto;
arquivamento preserva o arquivo anterior. Coleta de objetos antigos, grandes uploads,
transcodificação e integração com storage de produção ficam fora desta entrega.

A prévia local anterior permanece acessível explicitamente em desenvolvimento por
`?preview=1`, sem apagar o localStorage nem importar fixtures automaticamente.
Perfis profissionais, universos, direitos e publicação permanecem nos respectivos
fluxos de prévia; não são apresentados como persistentes por esta entrega.

## Contrato e acesso

API: `/api/v1/admin/catalog`, habilitada por `HANA_ADMIN_CATALOG_ENABLED=1`.
Todas as rotas exigem sessão administrativa ativa e concessão SQL `catalog_editor`.

| Operação | Método e caminho relativo |
| --- | --- |
| Validar / revogar sessão | GET / DELETE `session` |
| Listar obras (cursor UUID, até 50) | GET raiz |
| Ficha completa | GET `works/:id` |
| Criar / revisar obra com revisão otimista | POST `works` |
| Criar temporada / episódio | POST `works/:id/seasons` / `works/:id/episodes` |
| Criar / renomear categoria com revisão otimista | POST `categories` / PUT `categories/:id` |
| Registrar mídia na obra ou episódio da mesma obra | POST `works/:id/media` |
| Enviar / obter conteúdo privado | PUT / GET `media/:id/content` |
| Arquivar mídia | DELETE `media/:id` |

DTOs rejeitam campos desconhecidos; ator vem da sessão, motivo acompanha as mutações.
Conflitos de revisão e duplicidade retornam 409. Vínculos entre obras são rejeitados.
O BFF Next `/api/admin/*` usa cookie HttpOnly, SameSite Strict e Secure sob HTTPS,
verifica Origin nas mutações, limita payloads e nunca expõe o token ao armazenamento
local. Respostas administrativas não são armazenadas em cache.

Frontend: `HANA_PERSISTENT_ADMIN=1`, `HANA_ADMIN_API_ORIGIN` interno e
`HANA_ADMIN_WEB_ORIGIN` com a origem HTTPS da prévia. API:
`HANA_MEDIA_DIRECTORY` aponta para diretório privado durável do ambiente local.
Executar migrations antes de habilitar: PostgreSQL 19 e Neo4j 12, ambas aditivas.
O comando `HANA_LOCAL_ADMIN_BOOTSTRAP=1 node scripts/create-local-catalog-admin.mjs`
provisiona somente acesso de desenvolvimento, com bancos locais carregados no ambiente;
recusa NODE_ENV=production e grava a sessão de oito horas em arquivo local ignorado.
Não imprimir nem versionar esse código de acesso. Não existe provisionamento público
ou bypass de autenticação. Sair revoga a sessão no servidor.

## Critérios de aceite e evidências executáveis

- Cadastro sobrevive a reinício da API e navegador sem localStorage.
- Árvore mantém temporadas/episódios e arquivos vinculados à obra correta.
- Categoria criada/renomeada e tipo/gêneros retornam do servidor.
- Falhas de envio deixam o cadastro recuperável; substituição pode ser repetida.
- Edição de obra exige confirmação para descarte e mantém campos após erro.
- Acesso anônimo, consumidor, sem concessão e sessão revogada são rejeitados.
- Migrations novas e upgrades, replay e consumidores anteriores continuam aprovados.

`apps/api/src/admin-catalog.test.ts` verifica API, arquivos, revisão, vínculos,
gêneros e permissões em PostgreSQL/Neo4j descartáveis.
`scripts/test-persistent-admin.mjs` exercita cadastro pela árvore, arquivo real,
reinício da API, novo contexto de navegador, viewport móvel e proteção CSRF.
O job obrigatório browser-e2e executa esse cenário com serviços reais descartáveis.
As regressões de prévia continuam nos testes admin-ux e admin-media-explorer.
Não foram alteradas referências visuais ou tolerâncias.
