# HANA · Integrações para concluir o MVP

**INT-01 a INT-08** · Base [PR 191](https://github.com/delmacy/hana-media-system/pull/191) em d4eae3ba. Decisão de produto de 20/12/2026. Referências [auditoria](MVP_AUDITORIA_EXECUCAO.md), [MVP](../01-product/MVP_SCOPE.md), [ARQ-07](../03-engineering/IDENTITY_AND_ACCESS.md), [canais](../03-engineering/CHANNEL_GATEWAY.md), [segurança](../04-infrastructure/SECURITY.md) e [QA-001](TESTING_STRATEGY.md).

A ordem representa dependências de entrega. Cada etapa passa por contrato, implementação, regressão em ambiente descartável, homologação com sandbox e validação de produto. Publicação em produção é uma etapa separada. Os itens abaixo são critérios de execução. A tabela de evidências ao final diferencia código de homologação.

## Canais aprovados

| Público | Entrada | Prova e sessão | Superfície |
| --- | --- | --- | --- |
| Cliente web | Site direto | Código temporário enviado por WhatsApp | Next.js consumidor |
| Cliente WhatsApp | Link HTTPS no navegador do aplicativo ou no navegador externo | Mesmo código e mesma conta. O endereço de origem não prova identidade | Mesmo Next.js consumidor |
| Cliente Telegram | Mini App em /telegram | Dados assinados do bot trocados no servidor. Vínculo explícito mediante verificação da conta | Mesmo Next.js consumidor |
| Operador | Site administrativo em origem exclusiva | Credencial individual e aplicativo autenticador, permissões por ação | /operador e /admin, sem entrada em canais do cliente |

O UUID da conta HANA é a referência de biblioteca, histórico, progresso, passe e pedidos. Cookies são independentes em cada contexto. Não depender de compartilhamento de armazenamento entre aplicativos. O cliente pode abrir o site direto quando o aplicativo não mantiver cookies. O navegador que abre um link do WhatsApp depende do aplicativo e do sistema operacional. A autorização nunca usa User-Agent, nome de usuário, parâmetro ou identificação visual do navegador. A especialização visual por canal fica após o MVP.

## INT-01 · P0 · Identidade, MFA e entrega de código

**Responsáveis funcionais** · Identidade, integrações, web, banco, QA. CS-01, CS-02, CS-15, CS-16, CS-17. Pré-requisito para testar a operação completa.

1. Separar a origem administrativa da origem de clientes. Bloquear /admin, /operador e comandos administrativos na origem de clientes. Manter segredos de serviço e cookies separados. Recusar frames na administração. Não permitir que uma sessão de consumidor seja promovida.
2. Consumir o número normalizado em formato internacional. Manter a resposta de solicitação neutra. Usar o template de autenticação homologado na Cloud API com credenciais do servidor. Se o envio falhar, inutilizar o desafio. Limitar custo por destino, contexto e janela global. Expirar em cinco minutos, limitar a cinco erros e invalidar o anterior ao reenviar. Associar a prova ao navegador, identidade e finalidade. Não registrar código, destinatário ou token em log.
3. Abrir o Mini App em rota própria, validar no Nest a prova original, a data, o bot e o usuário. Consumir uma vez no PostgreSQL. Só emitir sessão para vínculo ativo. Oferecer confirmação explícita e OTP da conta existente para primeiro vínculo. Recusar perfil suspenso, prova adulterada, velha ou repetida. Conservar a entrada web como alternativa.
4. Exigir senha de operador e TOTP de aplicativo, separados do login por mensageiro. Provisionar operadores previamente por canal controlado. Bloquear reuso do passo do autenticador e limitar erros. Manter sessão máxima de oito horas, exigir prova recente para alterar e registrar a operação. Revalidar suspensão e escopos em cada pedido.
5. Testar troca de canal com a mesma conta e contas diferentes, reenvio, expiração, duplo consumo, desativação do operador, origem cruzada, logout independente e indisponibilidade do provedor. Verificar com Next compilado, Nest e PostgreSQL. Na homologação usar bot e número de teste, validar o template, retorno do WebView, navegação, teclado e retomada após segundo plano.
6. Antes de ativar publicamente, validar cadastro inicial, recuperação segura, substituição de telefone, revogação de vínculos, rotação de segredos, consentimento, política de retenção e telemetria de erros sem dados pessoais. Configurar limites e orçamento do provedor com números observados em sandbox. Não deduzir entrega de mensagem pela aceitação da API.

## INT-02 · P0 · TVMaze, imagens e importação em lote

Catálogo e integrações, BO-02/03. Depende da autoria autenticada. Importar somente metadados permitidos, guardar origem, atribuição, ID externo e data. Conferir limites, disponibilidade e termos da fonte antes de habilitar. Separar metadados e licença das imagens. Resolver homônimos por ID e ano. Simular o lote e mostrar diferenças por campo, com precedência da edição humana. Confirmar com motivo, gravar a versão no grafo e reconciliar a projeção. Incluir exportação, resultado individual e repetição apenas de falhas. Aceite com duplicidade, imagens sem licença, falha parcial, retomada e conflito entre abas.

## INT-03 · P0 · Ingestão e distribuição

Mídia, worker e infraestrutura, BO-04. Depende dos IDs de episódios. Autorizar envio direto ao armazenamento homologado com prazo, escopo, tamanho e tipo. Registrar manifesto, integridade, versão, provedor e eventos deduplicados. Retomar interrupções e separar vídeo, arte e faixas. Testar processamento fora de ordem e recuperação após reiniciar o worker. Conferir integridade e direitos antes de aprovar, manter a versão anterior até a troca e revogar reservas na substituição. Aceite com upload descartável em sandbox, falha de rede, órfãos, nova tentativa e nenhuma URL de origem exposta.

## INT-04 · P0 · Publicação automática e recuperação

Curadoria e worker, BO-05. Depende de mídia validada. Guardar fuso de exibição e instantes UTC, preservar a ordem prevista mesmo com lacunas. Implementar execução idempotente dos agendamentos com exclusão concorrente e revalidação de licença e mídia no instante da publicação. Separar rascunho, prévia, confirmação e restauração por nova revisão. Garantir invalidação da vitrine e histórico. Aceite com expiração na fronteira, episódio impedido, dois executores, suspensão, restauração sem reativar direito vencido e Home atualizada sem build.

## INT-05 · P0 · Reprodução nos três canais

Player, autorização e QA, FO-09/12. Depende de 01, 03 e 04. Verificar conta, passe, canal, território, janela de licença, aprovação e limite simultâneo. Definir o limite antes de ativar a política de produção. Entregar URL assinada curta e renovar somente se o acesso permanecer válido. Sincronizar posição, preferência, conclusão, áudio e legendas. Testar sessão expirada, revogação durante reprodução, retomada de outro dispositivo, reconexão, tela cheia, orientação, retorno ao aplicativo e encerramento. Validar nos três canais com material autorizado e conta de teste.

## INT-06 · P0 · Pagamento e assinatura

Comercial e financeiro, BO-06/07. Preparar Single Doramas com oferta versionada e mapeamento do provedor. Homologar as regras comerciais específicas de cada canal antes de disponibilizar uma compra no aplicativo. Integrar checkout e webhook verificado com rejeição de duplicatas, divergências e eventos fora de ordem. Conciliar conta, oferta, moeda, valor e período. Processar renovação, cancelamento, expiração, estorno e reativação com auditoria. Aceite com compra de sandbox, retorno sem confirmação, reprovações, estorno e mudança de acesso refletida imediatamente.

## INT-07 · P0 · Conta, privacidade e atendimento

Suporte, identidade e produto, BO-08. Completar troca de aparelho por desafio, notificações e resposta de chamados. Para excluir uma conta, reautenticar, conferir assinatura, separar retenção obrigatória de dados apagáveis e invalidar sessões. Revisar termos, privacidade e consentimentos por canal com responsável jurídico. Aceite com solicitação repetida, titularidade incorreta, acesso limitado por função, comprovante e conferência dos dados remanescentes.

## INT-08 · P1 · Homologação operacional e decisão de lançamento

QA e infraestrutura. Executar o ciclo completo com identidades e mídia sintéticas, seguido de homologação isolada dos fornecedores. Repetir em desktop, Android e iOS com Telegram, WhatsApp e navegador. Medir carregamento, p50/p95/p99, erros, conexões, fila, custos por código, início de reprodução e troca de dispositivo. Fixar limites de aceite com base nas medições. Exercitar backup, restauração e desligamento seletivo dos adaptadores. Registrar versão, dispositivo, ambiente, evidência e responsável por desvio. Liberar especialização visual após o fechamento funcional do MVP.

## Regressões e condições de parada

Preservar os testes da série 187–191, build, lint, tipos, componentes, PostgreSQL, Neo4j, Chromium, Compose e links. Exigir teste negativo por limite de confiança e reproduzir falhas antes da correção. Um teste sintético aprovado não substitui homologação. Bloquear ativação do canal com segredo ausente, provedor de teste em produção, violação de escopo, divergência de pagamento ou falha de restauração. Reverter desativando a integração e preservando trilhas e dados.

## Evidências e estado da entrega

| Pacote | Estado | Evidência ou dependência para avançar |
| --- | --- | --- |
| INT-01 | Implementação e ensaio sintético em [PR 192](https://github.com/delmacy/hana-media-system/pull/192) | [Procedimento de configuração e homologação](../04-infrastructure/IDENTIDADE_CANAIS.md). Falta configurar fornecedores, testar nos aplicativos reais e definir cadastro e recuperação antes de abrir o acesso ao público. |
| INT-02 | Próxima execução | Usar a revisão de candidatos já existente. Validar a cobertura de doramas, a atribuição e as licenças antes da carga inicial. |
| INT-03 a 05 | Planejados sobre contratos da PR 191 | Fila e publicação manual disponíveis para homologação. Exigem transporte, automação, mídia autorizada e política de simultaneidade para fechar o ciclo. |
| INT-06 a 07 | Planejados sobre contratos da PR 191 | Pedidos e protocolos persistidos em testes. Exigem conta de sandbox, configuração comercial por canal, tratamento de estornos, cadastro, recuperação e revisão jurídica. |
| INT-08 | Plano de homologação | Executar em staging separado com equipamentos reais e dados de teste. Medir e anexar evidências antes da decisão de produção. |

Os testes de [contratos de canais](../../apps/api/src/channels.test.ts), [identidade integrada](../../scripts/check-web-identity.mjs) e [migração](../../packages/database/src/migrations.test.ts) complementam as regressões existentes. A simulação exercita o navegador Chromium e o backend com banco descartável. O CI não envia mensagens nem configura contas reais.

## Reconciliação com a main

Este documento registra a implementação da branch original #192. As migrações
originais21/22 foram remapeadas para22/23 ao preservar as migrações anteriores da
main. O conjunto foi integrado em [#207](https://github.com/delmacy/hana-media-system/pull/207),
com a árvore administrativa e origem operacional conciliadas. A evidência atual
e as pendências estão no [pacote de reconciliação](backlog/CHANNELS_RECONCILIATION.md)
e no [painel de escopo](SCOPE_COMPARISON.md). Provedores sintéticos não significam
homologação comercial nem ativação automática dos canais no ambiente Cloud.
