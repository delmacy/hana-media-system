# HANA · Execução da auditoria do MVP

> Integração atual: os deltas desta auditoria foram reconciliados em [#204](https://github.com/delmacy/hana-media-system/pull/204), preservando universos e árvore. Consulte [INT-RECON-002](backlog/OPERATIONS_RECONCILIATION.md) para migração 21, testes e limites. As evidências da branch original abaixo são históricas.


Base [PR 190](https://github.com/delmacy/hana-media-system/pull/190) em 1feb7c0e. Next.js é a referência. [Escopo](../01-product/MVP_SCOPE.md), [telas](../02-design/NEXT_CINEMA.md), [identidade](../03-engineering/IDENTITY_AND_ACCESS.md), [biblioteca](../03-engineering/ACCOUNT_LIBRARY.md) e [estratégia de testes](TESTING_STRATEGY.md). A aprovação cobre desenvolvimento, testes e correções. Este plano explicita o trabalho até a homologação. Um item só está concluído com a evidência correspondente.

## Ordem de execução

Cada etapa depende dos contratos das anteriores. Casos independentes podem ser preparados durante a validação. Preservar a demonstração isolada e os testes da interface clássica. Pagamentos, envio de mensagens, mídia e operações com clientes reais ficam fora dos testes. Usar fixtures descartáveis. Não publicar a aplicação nem aplicar migrações de produção nesta entrega.

### 01 · P0 · Estabilização · Frontend e QA

- **01A** Corrigir a ordem de lançamento por episódio. Aplicar o calendário antes da filtragem por mídia e preservar o número do episódio. Recusar intervalos inválidos. Falha em E1 não pode antecipar E2. Confirmar limites inicial e final e transição entre temporadas.
- **01B** Detectar edição concorrente entre abas. Serializar a gravação local, comparar revisão e preservar histórico. Exercitar duas abas, salvar em uma e rejeitar o estado anterior na outra. O servidor deve repetir a verificação na integração.
- **01C** Resolver nome amigável e identificador estável, com e sem pesquisa. Evitar retorno a endereços externos ou administrativos. Testar acentos, ponto, conflito de identificadores e página inexistente. Mapa e ajuda só devem oferecer serviços disponíveis.
- **01D** Mostrar o mesmo progresso na ficha, no player e na biblioteca. Isolar anotações na troca de conta. Evitar doze leituras de ficha por página. Falha de catálogo não apaga favoritos. Verificar retomada, repetição e encerramento de sessão.
- **01E** Consumir curadoria na Home e no catálogo, com manifestação clara de indisponibilidade, sem dados fictícios na aplicação integrada. Cobrir servidor compilado com catálogo preenchido e vazio.

### 02 · P0 · Identidade de operador · API e banco

- Manter o login do consumidor independente. Vincular a conta ativa à sessão administrativa, prova de MFA do provedor homologado, validade máxima de oito horas e revogação. Exigir nova autenticação para operações críticas.
- Aplicar permissões no servidor por ação e escopo. Proprietário governa, editor cadastra, curador publica, mídia processa, atendimento consulta o cliente e financeiro concilia. Nenhum privilégio implícito pelo passe. Conceder somente permissões explicitamente atribuídas.
- Registrar autor, motivo, alvo, versão, data e resultado. Transação única para alteração e registro no mesmo banco. Testar consumidor, operador revogado, falta de MFA, escopo incorreto, sessão expirada, repetição, falha de gravação e conflito. Manter o acesso fechado sem o provedor.

### 03 · P0 · Acervo e ficha · BO-02/03 · Catálogo e frontend

- Cadastrar obra, temporada e episódio com ID permanente. Grafo para metadados e vínculos. PostgreSQL para direitos, mídia, publicação e auditoria. Sincronizar por evento idempotente e reconciliar projeções. Preservar a ficha sem mídia quando autorizada.
- Títulos alternativos, origem, idioma, país, formato, classificação, sinopse, elenco, créditos, imagens e licenças. Importação TVMaze com correspondência por ID externo, revisão de divergências e atribuição. Não substituir edição humana silenciosamente.
- Separar estado editorial, produção original, mídia, licença, publicação e disponibilidade. Mostrar totais, lacunas, arquivos com erro, duplicidade, revisão e vencimentos. Paginar no servidor e oferecer busca e filtros compostos.
- Para lotes de metadados, categorias, exportação, suspensão, agendamento e reprocessamento, exibir impacto, confirmação, motivo e resultado por item. Testar homônimos, concorrência, repetição do lote, falha parcial, despublicação e retomada sem duplicar.

### 04 · P0 · Recursos · BO-04 · Mídia e operações

- Transferir arquivos individualmente ou em lote para o provedor autorizado. Conferir obra, temporada, número, tamanho, tipo, integridade, duplicidades e lacunas antes da confirmação. Preservar a associação até a revisão. Tratar imagem, legenda e vídeo separadamente.
- Persistir fila, progresso, tentativas, erro, versão do ativo e identificador do provedor. Pausar, retomar após reinício, reprocessar falha isolada e substituir sem retirar a versão válida antes da aprovação.
- Consultar órfãos, integridade, volume por provedor, indisponibilidades e falhas. Testar interrupção, duplicidade, falha de validação, autorização vencida, logout do operador e nova tentativa idempotente. Agendamento não substitui validação técnica.

### 05 · P0 · Catálogo e publicação · FO-02 e BO-05 · Curadoria

- Palco e prateleiras com ordem, escopo, vigência, categorias, gênero e país. Distinguir seleção manual, novidades, calendário, popularidade medida e conteúdo pessoal. Curadoria controla a posição das áreas pessoais e nunca seleciona o histórico de alguém.
- Rascunho, prévia móvel e desktop, confirmação, histórico de versões e restauração. Publicação integral, progressiva e por calendário. Manter ficha autorizada após retirada da mídia e reservar “Em breve” para estreias confirmadas.
- Testar troca de destaque refletida sem novo build, ordenação estável, expiração no limite, ausência de episódios, suspensão imediata e recuperação da versão anterior.

### 06 · P0 · Reprodução · FO-09/12 · API e player

- Resolver sessão, passe, episódio, território, direitos vigentes, publicação, mídia aprovada e limite simultâneo. Só então emitir a reserva e a entrega de curta duração. Revogar e renovar conforme política. Nenhuma URL de origem no catálogo.
- Controlar erro de rede, avanço automático, legenda disponível, posição em milissegundos, pausa, busca, troca de dispositivo e encerramento. Testar permissão expirada, conta diferente, vídeo substituído, perda de rede e autorização renovada. Homologar mídia autorizada em navegador e aparelho físico.

### 07 · P0 · Clientes · BO-08 · Atendimento e identidade

- Busca paginada por código, contato verificado, assinatura e transação, com dados minimizados. Filtrar status, acesso, vencimento, pagamento e atendimentos. Resumo por conta com identidades, passe, dispositivos, eventos de cobrança, solicitações e auditoria.
- Diagnosticar acesso sem revelar o histórico pessoal. Encerrar sessão específica ou todas com confirmação. Implementar atualização de perfil, vínculo de aparelho por desafio, abertura e resolução de chamados, exclusão com protocolo e revisão de documentos antes da publicação.
- Testar busca sem privilégio, escopo de operador, troca de conta, encerramento seletivo, chamado duplicado, privacidade e preservação das sessões administrativas.

### 08 · P0 · Comercial · BO-06/07 · Pagamentos

- Oferta Single Doramas versionada e demais grupos indisponíveis para compra. Preservar condições anteriores. Comparação, checkout idempotente, retorno, pendência, recusa, recuperação e cancelamento da renovação.
- Confirmar pelo evento verificado do provedor e conciliar valor, moeda, pedido e conta. A interface de retorno não libera acesso. Relacionar assinatura, passe, pagamento, taxa, estorno e divergência. Restringir intervenções por permissão e registrar justificativa.
- Testar evento duplicado ou fora de ordem, falha antes de commit, alteração de preço, suspensão, reativação e estorno. Homologar provedor em sandbox antes de cobranças.

### 09 · P1 · Operação · Backoffice

- Central de tarefas com contagem real e link filtrado para falhas, lacunas, licenças, estreias, divergências, chamados e órfãos. Mostrar período e última atualização. Diferenciar zero de dado indisponível.
- Auditoria consultável por operador, alvo e período. Verificar contagem versus lista, paginação, lote com falha parcial, histórico preservado e ocultação por permissão.

### 10 · P1 · Homologação · QA e infraestrutura

- Preservar lint, tipos, build, testes Node, componentes, Playwright clássico e Cinema, PostgreSQL, grafo, Compose, links e ações obrigatórias. Verificar conteúdo e efeitos persistidos além do código HTTP. Não substituir testes existentes por contagem de rotas.
- Executar com dados sintéticos o cenário completo de cadastro, metadados, temporada, ingestão, falha e recuperação, direitos, programação, Home, checkout verificado, reprodução, retomada e suporte. Repetir com acesso negado e expiração.
- Em staging medir tempos p50/p95/p99, taxa de erro, memória, conexões, consultas por página e filas com volume crescente e catálogo representativo. Verificar navegação por teclado, toque, redução de movimento, desktop, Android e iOS. Registrar aparelho, navegador, versão e evidência. Não inferir capacidade a partir de fixtures pequenas.
- Antes de promover, conferir cópia de segurança, restauração, migração limpa e incremental, compatibilidade de leitura e reversão por desativação da funcionalidade. Preservar registros e versões. Homologação e autorização de produção são marcos separados.

## Estado da execução na PR 191

A [PR 191](https://github.com/delmacy/hana-media-system/pull/191) preserva a série anterior de mudanças até a PR 190. A aceitação de desenvolvimento e a de produção são independentes. As verificações abaixo usam bancos descartáveis e respostas sintéticas. Não há dados de clientes, envio de mensagens, transferência externa nem cobrança real nesses testes.

| Etapa | Implementado no código | Critério que ainda falta validar ou implementar |
| --- | --- | --- |
| 01 | Índice de lançamento estável, conflito entre abas, retorno interno, consulta por código ou endereço, curadoria na Home, cartões em lote e progresso da conta | Verificar latência com catálogo representativo e comportamento da troca de aparelho físico. Anotações no player integrado são temporárias. |
| 02 | Sessão de operador separada, prova de uso único, validade e confirmação recente, autorização por ação, consulta de permissões no servidor e trilhas de operação | Conectar provedor MFA, emissão e gestão de permissões pelo proprietário, rotação de acesso e registro de negativas. |
| 03 | Cadastro de obra, identificação e ficha versionada, temporada, episódio, associação a universo, consulta e revisão de candidatos. Publicação de eventos do grafo e projeção SQL | Ingestão TVMaze externa, confronto de campos por fonte, arte licenciada, edição e exportação de lotes com prévia, reconciliação recorrente de projeções. |
| 04 | Fila vinculada a episódios, lote e item persistidos, pausa, retomada, tentativa, falha, recebimento por versão, separação de imagem, vídeo e legenda, revisão, substituição e consulta de volume | Transporte até o provedor, verificação real de integridade, coleta de progresso, processamento automático, retomada de transferência após falha, lotes de arquivos na operação integrada e gestão de faixas por idioma. |
| 05 | Criação, ordenação de rascunho e ativação de prateleira, visibilidade do destaque, direitos por episódio, plano integral, progressivo e agendado, liberação e suspensão. A leitura filtra por mídia, direitos e publicação | O calendário exige liberação manual quando vence. Faltam executor agendado, vitrines dinâmicas, prévia responsiva de rascunho, restauração de versões e ficha pública sem mídia com autorização específica. |
| 06 | Validação de reserva e nova conferência de direitos ao retomar ou escrever progresso, revogação na troca de ativo, regressão em dois contextos de navegador | Entrega assinada de mídia e política de reprodução em produção, renovação em rede instável, legendas externas e dispositivos reais. O autorizador sintético continua proibido em produção. |
| 07 | Perfil por revisão, identificação do navegador, filtro de clientes por código, contato verificado, passe, vencimento, pedido pendente e chamado. Ficha com dispositivos, vínculos e solicitações, revogação seletiva ou geral, protocolo de exclusão e atendimento | Vínculo remoto por desafio, resposta e notificações de atendimento, verificação da identidade para executar a exclusão, retenção e textos legais aprovados. Uma solicitação não apaga a conta. |
| 08 | Consulta da oferta Single, pedido idempotente, adaptador de checkout hospedado, histórico e retorno sem ativação, conciliação de pedido e transação, protocolo de alteração de renovação | Homologação de checkout e webhook autenticado, recuperação da cobrança, tarifas e estornos, gestão de preços e alteração efetiva da recorrência no provedor. O protocolo não muda cobranças. |
| 09 | Pendências filtradas por permissão, contagem e horário de consulta, falhas, lacunas, órfãos, licenças a vencer, estreias vencidas, importações, chamados, divergências e busca de auditoria por ator, alvo, dia UTC ou ação | Filtros por intervalo, histórico consolidado entre domínios e relatórios de lotes parciais. |
| 10 | Execuções automatizadas com PostgreSQL, Neo4j, Next.js compilado, Chromium, testes de componentes, CLI, Compose e documentos | Medir carga, validar acessibilidade em aparelhos, homologar fornecedores e ensaiar restauração em staging. Ainda não há evidência de capacidade para 500 mil obras ou 1 milhão de assinantes. |

### Sequência de ativação e reversão

1. **Infraestrutura e dados**. Em ambiente de homologação isolado, testar cópia e restauração. Aplicar as migrações do projeto até a versão SQL 20 e manter o grafo no mesmo nível do código. Não reutilizar base de testes como produção. O catálogo depende do processamento dos eventos entre as bases. Se a projeção atrasar, conferir os eventos pendentes antes de repetir um cadastro.
2. **Identidade**. Manter a operação desativada até a conexão de um provedor de MFA confiável. O código interno `afterVerifiedMfa` pressupõe identidade já verificada. O navegador não pode gerar a prova. Definir no Nest e no Next os mesmos valores de escopo, território e canal em `HANA_CATALOG_SCOPE`, `HANA_CATALOG_TERRITORY` e `HANA_CATALOG_CHANNEL`. Configurar o endereço da API de identidade, a origem do Next e o segredo de serviço somente no servidor.
3. **Operador**. Após homologação, `HANA_OPERATIONS_ENABLED=1` nas duas aplicações habilita a entrada em `/operador`. O servidor exige sessão para `/admin`. A prova vale um minuto, a sessão até oito horas e a confirmação para gravações cinco minutos. Conceder leitura por área e escrita separadamente. Exemplos de áreas são `catalog`, `media`, `curation` e `support`. As aprovações técnicas, licenças e liberações usam `quality:write`, `rights:write` e `release:write`. O financeiro e a auditoria têm leitura separada. Suspender o operador bloqueia as próximas operações. Revogar sessões antes de reativar uma conta.
4. **Catálogo e mídia**. Cadastrar no Acervo, associar a universo, conferir temporada e episódios, abrir tarefa, receber confirmação técnica pelo adaptador de confiança e revisar contra a licença. O recibo de transferência é interno. O sistema não transfere bytes ao enfileirar um nome. Programar, conferir a posição na vitrine, publicar e verificar a remoção após suspensão. Separar as funções de cadastro, aprovação e publicação.
5. **Comercial e consumidor**. Injetar apenas adaptadores homologados na composição da API. Sem checkout configurado não há link de cobrança. Validar preço, identidade, vigência e reenvio antes de liberar acesso pelo evento de pagamento verificado. Conferir retomada em outra sessão e negar após revogação. Fechar primeiro as dependências P0 da tabela, em ordem numérica.
6. **Reversão**. Desligar a operação nas duas aplicações e interromper os adaptadores se uma validação falhar. Preservar registros de versão, eventos e auditoria. Reconciliar pedidos, filas e projeções antes de reabrir. Não reverter o esquema apagando dados.

### Evidências reproduzíveis

- [Testes administrativos](../../apps/api/src/operator.test.ts) exercitam a prova, permissões, grafo, conflitos, prateleira, fila, licença, aprovação, suspensão e revogação.
- [Aplicação compilada](../../scripts/check-cinema-build.mjs) verifica superfície de produção, curadoria, ficha por código e endereço e mapa.
- [Serviços de conta e operação](../../scripts/check-web-identity.mjs) e [reprodução e biblioteca](../../scripts/check-account-library.mjs) exercitam o navegador contra Next, Nest e PostgreSQL em ambiente descartável.
- [Jornadas da interface](../../tests/cinema/cinema.spec.ts) e [componentes](../../apps/web/component-tests/cinema.test.tsx) complementam os testes clássicos preservados.
- [Execuções da PR](https://github.com/delmacy/hana-media-system/pull/191/checks) registram as verificações de cada revisão. Uma execução da interface com dados de demonstração não comprova integração de fornecedores.
