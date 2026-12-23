# DEV · Contratos e evidências dos primeiros módulos

[PLN-007](MVP_MODULAR_DEV.md) · A01–A05 e B01 · Base e7a1a9e · [Identidade](../03-engineering/IDENTITY_AND_ACCESS.md) · [QA-001](TESTING_STRATEGY.md)

Os exemplos abaixo são sintéticos. A aprovação de um teste isolado não autoriza comunicação com clientes, abertura do cadastro público ou venda.

## A01 e B01 · Conta de consumidor

O cadastro é uma intenção explícita diferente de login. Na prévia com entrega simulada, a API anuncia a capacidade em `methods.registration`. O site envia `intent=register` junto ao pedido de desafio e à verificação. O telefone chega normalizado no formato internacional. O navegador não escolhe o namespace, a duração, o destinatário de entrega, o UUID ou o perfil de acesso. A integração oficial continua com cadastro desligado até a definição de risco e privacidade.

| Situação | Prova e controle | Efeito esperado |
| --- | --- | --- |
| Número novo | Cadastro explícito, código entregue, mesmo contexto, finalidade e telefone | Criar conta, vínculo e sessão de consumidor na mesma transação apenas depois da prova válida |
| Número já vinculado | Login com novo código, conta e vínculo ativos | Conservar o UUID. Recusar cadastro duplicado sem promover a tentativa a login |
| E-mail opcional na prévia | Adicionar o primeiro endereço na central com sessão de consumidor recém-criada e código de finalidade exclusiva. Recuperar no login somente com código para identidade já ativa e verificada | Preservar UUID, auditar sem gravar endereço na auditoria, encerrar sessões e reservas anteriores na recuperação. Recusar contas administrativas, suspensão, repetição, mudança de contexto ou substituição do e-mail |
| Número perdido, reciclado ou desvinculado | Recuperação com e-mail previamente verificado. Sem esse vínculo, encaminhar a suporte. Segurança e produto ainda precisam definir a prova adicional e prazo de contestação | Não transferir histórico, apagar vínculo ou criar conta substituta automaticamente |
| Troca de número | Sessão recente e prova da nova posse são necessárias. Falta definir confirmação pelo canal anterior e recuperação excepcional | Manter mudança desabilitada até aprovação. Ao efetivar, preservar UUID, registrar motivo e invalidar sessões anteriores |
| Código incorreto, reenviado, vencido ou reutilizado | Tentativas e limites no servidor. Nova emissão substitui a anterior na prévia | Resposta inicial neutra, sem sessão indevida. Duas confirmações não criam contas duplicadas |
| Suspensão ou sessão revogada | Verificar status no servidor a cada uso | Negar ingresso e novas autorizações. Recuperação de conta não remove suspensão |
| Vínculo com Telegram | Prova assinada recente e intenção de vínculo separada | Recusar combinação com cadastro e reutilização de código de login |
| Operador | Origem administrativa, credencial individual, MFA e permissão por ação | Nenhuma sessão de cliente confere acesso administrativo |

## A02 · Eventos financeiros e acesso

A oferta imutável determina o valor em centavos e o universo do pedido. O pagamento representa um fato financeiro confirmado, a assinatura registra a vigência e o passe materializa o direito por universo. Revalidar sessão, publicação, mídia e licença mesmo quando existe passe.

| Evento | Pedido e pagamento | Vigência e acesso |
| --- | --- | --- |
| Criar ou repetir pedido | Uma intenção por chave idempotente, conta e termos compatíveis | Sem efeito |
| Voltar do checkout, evento inválido ou divergente | Não aceitar a tela como prova. Investigar divergência sem dados do cartão | Sem concessão |
| Pendente ou recusado | Registrar estado verificado sem contabilizar venda aprovada | Não estender nem remover um período anterior válido |
| Aprovado | Verificar autenticidade, consultar o recurso, conferir vendedor, ambiente, referência, oferta, moeda e total | Uma concessão. Início inclusivo e fim exclusivo |
| Repetido, atrasado ou ausente | Deduplicar, consultar estado atual e reconciliar | Não repetir o efeito financeiro nem a concessão |
| Fim de vigência | Manter o histórico e negar nova reserva sem direito válido | Exemplo em São Paulo, de 31/01/2028 às 12h até 29/02/2028 às 12h. Em 2027 o fim equivalente é 28/02 |
| Renovação, interrupção ou reativação | Distinguir solicitação de pagamento efetivo. Produto e financeiro devem aprovar manual ou recorrente, fronteiras e tolerância | Nenhuma extensão por mera solicitação |
| Reembolso ou contestação | Preservar evento original. Financeiro define tratamento integral, parcial, contestação aberta e reversão | Não conceder período adicional. Aplicação da política de suspensão e restituição pendente de decisão |

## A03 e A04 · Cenário reproduzível

[Gerador](../../tests/dev/scenario.mjs) com relógio avançável, mocks de canal, lançamento de Mini App, metadados, mídia e pagamento. A obra sintética tem ID estável, origem, tipo, gênero e coleção. Uma temporada contém três episódios com IDs próprios, referências de mídia e licença em território de teste. Trailer expirado, imagem, legenda e bastidor sem associação exercitam revisão. A categoria editorial é extensível. A aprovação técnica e o direito de publicação são independentes. Sem autorização comprovada, nenhuma mídia é liberada.

O grafo mantém a descrição. PostgreSQL mantém referências, direitos, pagamentos e autorização. A coleção externa pertence à obra. A posição na coleção, o título e a ausência de código registral nunca substituem IDs internos. A amostra fica desabilitada.

1. Preparar dependências com Node 24 e npm 11 ou posterior. Usar os serviços descartáveis de [PR checks](../../.github/workflows/pr-checks.yml) ou equivalentes locais, com PostgreSQL em banco dedicado `hana_test` e Neo4j isolado. Não apontar suites de teste para o acervo do desenvolvedor.
2. Executar `npm run build`. Usar `NODE_ENV=test`, `DATABASE_URL` local e `GRAPH_URI`, `GRAPH_USER`, `GRAPH_PASSWORD` dos bancos descartáveis. Não carregar credenciais de provedores.
3. Executar `npm run test:dev` para contratos e integração financeira. O preload intercepta TCP do processo Node antes da resolução de host, aceita loopback e faz o teste falhar em tentativa externa, mesmo tratada pelo adaptador. A proteção é específica dessa suíte. Não substitui isolamento de rede de navegadores, outros processos ou infraestrutura.
4. Executar `npm test` para os módulos, incluindo migrações e grafo. Com Chromium instalado, executar `node scripts/check-cinema-build.mjs` para preparar os estáticos do standalone e depois `node scripts/check-web-identity.mjs`. O código de teste permanece no processo de teste.

## A05 · Sinais operacionais e critérios de parada

| Responsável | Dados mínimos e finalidade | Acesso e retenção |
| --- | --- | --- |
| Identidade e segurança | UUID, resultado da verificação e contadores para detectar abuso | Acesso restrito. Nunca registrar código, token, telefone, cookie ou mensagem. Expiração da prova em cinco minutos na prévia |
| Financeiro | Referência opaca de pedido, evento, estado e contagem de duplicatas para conciliação | Consulta auditada. Prazo fiscal e de contestação a validar com jurídico |
| Curadoria e operações | ID de obra, versão, licença, estado da fila e tentativas para recuperação | Ocultar URL de origem, assinatura de mídia e dados do fornecedor. Prazo da evidência de direitos a validar com jurídico |
| Produto e suporte | Conta, progresso, tipo de protocolo e decisão de acesso para retomada e suporte | Dados individuais fora do grafo. Produto e privacidade definem prazos, exportação e exclusão antes da abertura pública |
| Infraestrutura | Correlação opaca, duração, estado HTTP, atraso e resultado do restore | Sem payloads ou segredos. Descartar dados sintéticos ao final do ensaio. Prazo de logs e cópias reais sujeito a revisão de segurança |

Medir carga fria e aquecida separadamente, iniciando com LT-001 de 1 a 5 usuários. Registrar versão, concorrência, duração, amostras, erros e percentis. Referências de [desempenho](../04-infrastructure/PERFORMANCE_BUDGET.md) para autorização p95 de 250 ms, progresso 200 ms, aceite durável de webhook 300 ms e erro técnico abaixo de 1% em carga normal. [Recuperação](../04-infrastructure/DISASTER_RECOVERY.md) propõe perda máxima de uma hora e recuperação conjunta em quatro horas, sujeita à medição e à edição do grafo.

Interromper o ensaio por acesso indevido, duplicação financeira, perda de gravação confirmada ou vazamento. Desvio de meta requer diagnóstico e nova medição antes da recomendação de piloto. Infraestrutura e produto ainda devem aprovar a carga de referência e limites operacionais finais. Metas de laboratório não representam capacidade homologada.

## B02, B03 e C02 · Gestão de ofertas

Na origem administrativa, abrir **Ofertas** na operação com MFA. A consulta exige `finance:read`. Criar, ativar ou encerrar exige `finance:write`, segunda prova recente e motivo auditado. Nenhuma permissão é atribuída automaticamente. A criação fixa o escopo aprovado Single Pass Doramas, um mês e BRL. A entrada monetária aceita vírgula ou ponto e duas casas decimais.

- Criar uma versão insere rascunho e elegibilidade na mesma transação. A versão anterior continua válida.
- Apenas um mapeamento sincronizado para a versão, provedor e ambiente atuais permite ativar. A operação administrativa não pode declarar a sincronização. O ensaio usa o adaptador e o mapeamento sintéticos.
- Ativação e encerramento bloqueiam novas vendas da versão anterior, mantendo preço e vínculo de pedidos já registrados. Um formulário desatualizado exige nova consulta. Versões antigas não podem substituir uma revisão mais nova já ativada.
- [Ensaio integrado](../../scripts/check-web-identity.mjs) cobre a falta de permissão, criação na interface, mapeamento ausente e em outro ambiente, ativação concorrente, preservação de pedido anterior, retirada de venda e auditoria.

## C01 e E03 · Suporte à conta

A ficha de atendimento exige `support:read` e é auditada. A consulta de pedidos da conta requer também `finance:read`. Nenhuma ação de atendimento altera uma transação financeira. Para suspender e reativar clientes, conceder separadamente `accounts:write` a um operador autorizado. As duas ações exigem MFA recente e motivo.

Suspender revoga sessões de consumo, reservas de reprodução e desafios da conta. Reativar permite somente novo login. Não altera vigência, vínculo ou histórico. A ação não abrange operadores, editores administrativos, a própria conta ou bloqueios impostos por outros mecanismos. A recuperação excepcional e a troca de número aguardam as decisões de A01.

## B04 e C03 · Fila de mídia isolada

A [árvore persistente e o lote de 50 obras](../../apps/api/src/admin-catalog.test.ts) usam IDs estáveis, tipo e gênero. Repetir o mesmo lote mantém as associações. Uma revisão divergente retorna conflito por item. Os registros do Bunny ficam inativos até a revisão da mídia e da licença.

O comando `npm run worker:dev -- manifesto.json entrada armazenamento` inicia o [processamento local](../../scripts/dev-media-worker.mjs) após o build. Usar somente `NODE_ENV=test`, `APP_ENV=test`, conexão local com o banco descartável `hana_test`, diretórios existentes e distintos, mídia sintética e FFprobe no PATH. O processo padrão permanece sem efeito externo. O worker de DEV acompanha uma lista fixa de tarefas até SIGINT ou SIGTERM. Para modificar o manifesto, reiniciar o processo.

O manifesto segue o [contrato de ingestão](../../packages/integrations/src/ingestion.ts) com `schemaVersion` 1. Cada elemento de `items` exige `clientItemId` igual ao UUID da tarefa enfileirada pelo operador, `episodeId`, `fileName`, `sizeBytes` e `checksumSha256`. Usar `kind` igual a `episode-video` para MP4 ou `subtitle` para WebVTT com `locale`. O arquivo precisa corresponder à tarefa, ao episódio e ao manifesto. Outras categorias da árvore não recebem conversão automática.

O lock da conexão é liberado em caso de queda. A revisão da tarefa impede confirmação obsoleta depois de pausar ou repetir. Após reinício, uma cópia já concluída só é aceita depois de verificar de novo o tamanho e a integridade. Arquivo inválido fica em falha na fila. Corrigir a origem, revisar eventual cópia divergente e repetir só a tarefa afetada. O vídeo ou legenda validado fica inativo em revisão. Não há envio ao Bunny nem publicação automática.

O [ensaio de concorrência e retomada](../../tests/integration/media-worker.test.mjs) gera vídeo e legenda sintéticos, interrompe o fluxo antes do recibo e testa duas execuções, episódio divergente, alteração de conteúdo, seleção de falhas e repetição sem duplicação.

## D02 · Calendário em DEV

Para ensaiar agendamentos, habilitar `HANA_DEV_SCHEDULER=1` na API de teste e no worker de DEV, usando o mesmo escopo, território e canal de direitos (`HANA_CATALOG_SCOPE`, `HANA_CATALOG_TERRITORY` e `HANA_CATALOG_CHANNEL`). Exige `NODE_ENV=test` e é indisponível em produção.

Agendar no painel mantém a liberação manual até um operador com permissão `release:write` confirmar a revisão por MFA recente. A confirmação fixa episódio, mídia ativa, data UTC e contexto. A fila revalida autorização do operador, versão, integridade do plano, mídia e licença no instante da execução. A primeira pendência bloqueada impede avançar agendamentos posteriores da mesma obra. Revisar o plano e a licença, liberar manualmente quando elegível ou suspender o item e criar um novo plano. A fila não concede direitos. O agendamento de DEV não ativa um agendador em produção.

O [teste de operação](../../apps/api/src/operator.test.ts) simula o instante anterior, o horário exato em dois executores e uma tentativa após expiração de licença. Os fluxos integral e progressivo preservam a validação transacional de direitos.

## C04, D03 e E04 · Amostra, reprodução e carga

O [ensaio de amostra](../../tests/dev/sample.test.mjs) injeta uma política exclusiva de teste para uma obra, janela, território e dois episódios explícitos. Exige sessão ativa, universo público e ativo, mídia e publicação válidas e licença que inclua também o escopo `synthetic-sample`. Não grava passe nem copia o vídeo. O terceiro episódio continua bloqueado. Essa hipótese de produto fica desligada no aplicativo.

Na [jornada do navegador](../../scripts/check-account-library.mjs), o gateway local aceita somente endereço assinado de curta duração. O teste recusa acesso sem assinatura ou adulterado, expira a reserva e pede nova autorização. Na interface, recarregar revalida sessão e licença. O ensaio usa um clipe artificial e não mede disponibilidade de CDN.

LT-001 executa cinco consumidores e mede separadamente o primeiro lote e cem decisões SQL aquecidas, incluindo negativas esperadas. Conferir `review` com os orçamentos p95 de 250 ms e p99 de 750 ms. Qualquer decisão incorreta falha o teste. Se ultrapassar os orçamentos, revisar fila de conexões, consultas e índices antes de ampliar o piloto. A medição não cobre latência de rede, vídeo ou capacidade de produção.


## C01 · Recuperação na prévia

A [decisão de identidade](../03-engineering/IDENTITY_AND_ACCESS.md) aprova e-mail opcional verificado. Em `createPreviewLogin`, o primeiro vínculo exige sessão criada nos últimos cinco minutos e confirmação no canal simulado. A prova está vinculada ao contexto, conta e sessão. Na tela de login, uma segunda prova independente permite recuperar a conta, sem trocar o telefone. O [teste de identidade](../../apps/api/src/identity-login.test.ts) verifica concorrência, recusa de substituição, sessão antiga e tentativa cruzada. O [teste de navegador](../../scripts/check-web-identity.mjs) usa duas janelas isoladas.

O prazo curto é de ensaio. Não há entrega externa de e-mail ou fallback de produção. Para homologar, segurança deve revisar a reautenticação, o tratamento de números reciclados, a revogação do canal perdido e o provedor de entrega. Sem essa política, a recuperação do acesso por e-mail não impede uma nova tentativa pelo telefone anterior.

## D03 · Som e legenda durante a retomada

A migração PostgreSQL 29 adiciona `engagement.preferences.muted` com valor inicial falso. A gravação mantém a revisão otimista. Um cliente anterior que omitir o campo preserva o valor existente. A preferência de som ligado ou desligado acompanha a conta, enquanto o volume físico permanece local. O ensaio disponibiliza uma faixa de áudio do clipe e uma legenda WebVTT em português. Múltiplas dublagens e faixas do provedor dependem da mídia e do contrato de G01.

O adaptador pode entregar apenas vídeo ou emitir dois tickets temporários independentes depois da autorização. O navegador aceita a faixa de texto somente da mesma origem autorizada do vídeo. O gateway local permite leitura CORS apenas para a origem de loopback explicitamente configurada. No [teste integrado](../../scripts/check-account-library.mjs), a segunda tela recupera som desligado, posição, velocidade e legenda desativada. Ativar a legenda carrega as falas e atualiza a primeira tela ao retomar. Outra conta conserva o próprio estado.

Aplicar somente em bases descartáveis neste ciclo. Antes de promover, lembrar que executáveis antigos rejeitam histórico de migrações desconhecido. Em caso de regressão, usar correção compatível com v29 ou restaurar em destino novo e reconciliar conforme o [roteiro](../04-infrastructure/STAGING_REHEARSAL.md). Não apagar histórico nem coluna como forma de recuo.
