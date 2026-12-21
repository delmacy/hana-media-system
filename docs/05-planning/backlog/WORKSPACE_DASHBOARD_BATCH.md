# ADM-CATALOG-004 — Workspaces e indexação em lote

Base: `25f048c4e8dc697c5126cb6462c8b08074809d35`.
Solicitação do proprietário: painel de universos como workspaces, cinco modelos
asiáticos com ícones, criação simples e API para cadastrar/indexar 50 obras.
Referências: ADR-DATA-001, ARQ-05, TPL-002, BLK-109, BLK-111, ADM-CATALOG-003.

## Escopo e aceite

- Painel de workspaces com ícone, nome e contagem; abre a árvore existente.
- Modelos Doramas, Animes, Donghua, Mangás, Minidramas e Mininovelas Online criados sob demanda;
  não representam ofertas comerciais, publicação nem dados demonstrativos.
- Nome e identidade visual configuráveis na criação. Auditoria automática
  registra a criação sem pedir justificativa ao operador.
- API autenticada recebe até 50 obras com referências Bunny Stream opcionais,
  retorna resultado por item e aceita repetição idempotente por IDs estáveis.
- API também aceita até 50 universos. Nenhuma transação distribuída prometida;
  resultados parciais são explícitos e o mesmo manifesto pode ser reenviado.
- Referências de biblioteca/vídeo ficam no PostgreSQL, em estado registrado e
  não ativo. Não buscar URL arbitrária, enviar bytes, publicar ou autorizar playback.
- Testes com PostgreSQL/Neo4j descartáveis, referências sintéticas e sem Bunny real:
  autorização, limite, replay, conflito, referência duplicada, persistência e UI móvel.

## Compatibilidade e limites

Usa tabelas existentes, sem migration. `theme_key` mantém a identidade visual do
universo; a UI mapeia temas conhecidos a ícones, com fallback para tema legado.
Sem dependências novas, sem alterações em referências visuais ou tolerâncias.
O upload direto TUS e a reconciliação autenticada do Bunny real continuam sujeitos
à integração/homologação do provedor. Esta entrega implementa a alternativa de
indexação solicitada, não um uploader nem descoberta automática da biblioteca.

Contrato e exemplos: [API de lotes](../../03-engineering/ADMIN_BATCH_API.md).

O job de navegador compila `@hana/contracts` antes de iniciar Next.js: os modelos
de universo são uma dependência compartilhada de runtime, não apenas tipos.
Nenhuma asserção ou gate de CI foi removido.
