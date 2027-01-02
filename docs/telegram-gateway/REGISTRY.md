# HANA Gateway — Registro de canais e fornecedores (G1)

Data: 31/12/2026 (America/Sao_Paulo)
Projeto Supabase: hana-lite
Migração aplicada: 20261231122417 — hana_gateway_channel_provider_registry_v1

## Situação

Implementado e confirmado no banco. Schema privado hana_gateway, sem alteração das tabelas públicas existentes. Não há fornecedores, canais ou autorizações reais cadastrados nesta etapa. Os dados sintéticos de teste foram revertidos. Nenhum acesso ao Telegram ou publicação foi feito.

## Decisões

- Cadastro físico único: channels. Cada chat_id Telegram pode ocorrer uma única vez, seja origem, distribuição, comunidade ou sandbox. IDs Telegram são texto; fornecedores e canais possuem UUID interno.
- Um fornecedor pode ter vários canais de origem; cada canal de origem pertence a um fornecedor. O mesmo canal não pode representar dois destinos nem ser simultaneamente origem e destino.
- Um destino de distribuição é identificado logicamente por universo, mercado, idioma do público e volume. Apenas um volume por rota aceita novas ingestões. Os volumes anteriores podem continuar ativos para leitura.
- Comunidade e sandbox são registrados, mas nunca são candidatos para ingestão de produção.
- Mercados têm seus territórios e idiomas explicitamente cadastrados. O idioma de público é distinto da classificação de idiomas na origem (metadados, áudio e legenda).
- Autorização por origem, universo e território, com referência de comprovação, período e estado. Aprovação do registro NÃO substitui a validação dos direitos específicos da obra/variante nem das restrições da plataforma. Mercado multiterritorial exige cobertura integral de seus territórios.
- Somente candidato de registro: resolve_registry_candidate verifica origem e fornecedor ativos, autorização vigente para cada território, universo e mercado habilitados e destino ativo com permissão de publicação registrada e recebimento de ingestão aberto. A aplicação/worker deve revalidar o acesso real e a licença da mídia antes de publicar.
- A confirmação da administração do bot fica separada da confirmação da permissão de publicação. Nenhuma credencial, token de bot, sessão de Telegram ou segredo deve ser armazenado no cadastro.
- Registro operacional fica em schema privado, RLS habilitado em 10 tabelas, sem acesso de anon/authenticated. service_role possui apenas as permissões registradas de SELECT/INSERT/UPDATE e chamada da função de consulta, não DELETE. Não expor esse schema na Data API nem distribuir a chave de serviço para navegador/worker. Uma futura API backend deverá conceder operações pontuais, autenticadas e auditadas; não dar a clientes o acesso integral ao banco.

## Tabelas

| Tabela | Finalidade |
|---|---|
| universes | Taxonomia de conteúdo |
| locales | Idiomas/localidades |
| territories | Territórios explicitamente suportados |
| markets | Mercados operacionais |
| market_territories | Composição territorial dos mercados |
| market_locales | Idiomas de público por mercado |
| providers | Fornecedores e estado |
| channels | Canais físicos e configuração de rota |
| source_channel_languages | Idiomas dos canais de origem por finalidade |
| source_authorizations | Autorizações de escopo de origem por território |

Visões privadas: source_channels, distribution_channels. Função SQL invoker: resolve_registry_candidate.

## Cadastro gradual

1. Criar fornecedor no estado pending; habilitar somente após validar identidade e autorização.
2. Criar canal de origem ligado ao fornecedor, com ID oficial confirmado. O estado active exige telegram_chat_id.
3. Registrar idiomas informativos e aprovações por universo/território, documento de evidência e início/fim de validade.
4. Criar canal de distribuição como planned, com universo, mercado, localidade e volume. Verificar fisicamente o ID e a permissão de publicação antes de marcá-lo active e accepts_ingest=true. Registrar estado do bot quando verificado.
5. Ao abrir volume seguinte, fechar accepts_ingest no volume anterior e abrir no novo em uma única transação. Não retirar acesso às mídias antigas somente por fechar o recebimento de novas mídias.
6. Consultar resolve_registry_candidate; o próximo módulo aplicará direitos da mídia, confirmação de destino, deduplicação, fila, lease/heartbeat e reconciliação. Não utilizar a função sozinha para disparar transferência.

O mercado BR e os cinco universos (webnovelas, doramas, animes, filmes, series) são dados de referência. Idiomas pt-BR, pt, es-419, es, en foram cadastrados. Novos mercados/territórios/idiomas podem ser incluídos gradualmente. Ainda não foram criados canais físicos/fornecedores reais; o catálogo antigo ainda não está vinculado ao novo registro.

## Evidência

Migração confirmada no histórico do projeto. Teste SQL em subtransação revertida:
- 500 fornecedores, 500 fontes e 60 volumes de distribuição sintéticos: PASS.
- unicidade de chat, volume e volume aberto: PASS.
- separação de idiomas e bloqueio de sandbox: PASS.
- associação de autorização ao fornecedor correto, exigência de evidência e bloqueios para origem/fornecedor pausado, escopo expirado/revogado e universo/idioma incompatível: PASS.
- expansão territorial, bloqueio parcial, mercado desabilitado e troca de volume: PASS.
- RLS e ACLs, negação real para anon/authenticated e execução efetiva service_role: PASS.
- 0 fornecedores/canais/autorizações de teste retornaram como persistidos.
- Catálogo preservado: 14 capítulos, 13 capas, 1 importação.
- Checagem Supabase de security/performance/health, severidade warning ou superior: concluída, nenhum achado informado (não equivale a auditoria independente).

## Próximos passos

A fila existente de importações não foi substituída. Preparar integração de registry com a fila de trabalhos, reivindicação atômica, lease/heartbeat, retry com backoff, reconciliação de publicação incerta e painel admin. Depois validar integração com o PC e Telegram em canais privados de teste, antes de operar na VPS.
