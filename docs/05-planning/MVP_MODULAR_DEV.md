# HANA · Do desenvolvimento local à decisão de lançamento

**PLN-007 · v0.1.0 · Plano de execução proposto**

Base [2167804](https://github.com/delmacy/hana-media-system/commit/216780402779632c56a204b11adb10b41a247d45) · [Escopo aprovado](../01-product/MVP_SCOPE.md) · [WBS](WBS_EXECUTION_TASKS.md) · [Sprints](SPRINT_SEQUENCE.md) · [Integrações](MVP_INTEGRACOES_CANAIS.md)

[Execução por tarefa e evidências](DEV_PROGRESS.md) · [Preparação de homologação](../04-infrastructure/STAGING_REHEARSAL.md)

**Meta de DEV** — Um cliente de teste entra, escolhe o Single Pass Doramas, paga em simulação, assiste, retoma em outro dispositivo e perde o acesso quando a vigência termina. O operador consegue explicar cada decisão, tratar falhas e recuperar o sistema sem duplicar pagamentos ou permissões.

## Como executar

Os ciclos abaixo detalham o trabalho restante de S008 a S012. Preservam os marcos e as evidências do PLN-006. É possível continuar a implementação sintética enquanto falta homologação, sem declarar encerrada a sprint formal correspondente. Cada linha orienta um pacote de trabalho. Conferir primeiro o que já existe e implementar apenas a lacuna.

| Ciclo | Resultado demonstrável | Ambiente |
| --- | --- | --- |
| D1 | Regras pendentes identificadas, contratos e dados de teste reproduzíveis | DEV isolado |
| D2 | Cadastro, oferta, catálogo e controles administrativos testáveis separadamente | DEV isolado |
| D3 | Conta recuperável, pedido persistido, fila de mídia e política de acesso testados | DEV isolado |
| D4 | Pagamento conciliado, catálogo publicável e autorização temporária funcionando | DEV isolado |
| D5 | Jornada integrada no navegador, painel de suporte e recuperação verificados | DEV isolado |
| D6 | Versão candidata aprovada para homologação, com evidências e reversão ensaiada | DEV isolado |
| H1 | Integrações oficiais verificadas individualmente, em paralelo quando possível | Servidor de homologação isolado |
| H2 | Jornada completa nos canais e decisão de prontidão | Homologação com dados de teste |
| P1 | Ativação final controlada e piloto, somente após autorização explícita | Produção |

- Trabalhar em um ciclo por vez. Dentro do ciclo, distribuir linhas independentes por módulo. A coluna de dependências só aponta para ciclos anteriores. Uma decisão em aberto segura apenas seus consumidores. Continuar os demais pacotes elegíveis e registrar o impedimento.
- D1 a D6 rodam sem chamadas a provedores, envios, chaves reais ou servidor público. Usar PostgreSQL e Neo4j locais descartáveis, relógio controlado, respostas sintéticas e bloqueio de saída dos adaptadores de teste. No notebook, os testes de navegador isolados podem rodar diretamente com Node e Edge. Executar as suítes com bancos no ambiente de desenvolvimento preparado.
- Antes de iniciar cada pacote, registrar responsável, revisor, SHA, arquivos e riscos conforme [modelo de trabalho](WORK_PACKET_TEMPLATE.md). Encerrar com PR, teste positivo e negativo, resultado observável e evidência sem dados sensíveis. Registrar falhas e pendências separadamente de aprovações.
- Os códigos WBS indicam rastreabilidade. Os requisitos de identidade, consumo e canais também seguem INT-01 a INT-08. A passagem a H1 exige D6 concluído e autorização para os recursos de teste correspondentes. Uma falha em H1 não impede o ensaio dos outros provedores.

Consulte os [contratos, cenários e critérios operacionais de D1 e B01](DEV_CONTRACTS.md) para executar os testes isolados.

## Ponto de partida e decisões

**Mercado Pago** — Conexão de teste alinhada. No notebook, o vendedor respondeu HTTP 200 e o Checkout Pro abriu a preferência de R$ 9,90. Reutilizar o adaptador e a configuração de sandbox. O [ensaio do formulário](../03-engineering/MERCADO_PAGO_SANDBOX.md) cria uma preferência isolada. A prova de pagamento vinculado a um pedido HANA, seguida de acesso efetivo, pertence a H2. A ativação do provedor em produção fica exclusivamente em P1.

| Tema | Base para trabalhar agora | Decisão que exige registro |
| --- | --- | --- |
| Comercial | Uma compra avulsa de um mês no Checkout Pro. Manter apenas Single Pass Doramas contratável. | Produto e financeiro definem renovação manual ou recorrente, vigência, tolerância, cancelamento, reativação, estorno e contestação. Recorrência exige fluxo próprio e homologação antes de ser oferecida. |
| Conta | Reaproveitar login, sessão e MFA existentes. Simular o código de uso único. | E-mail verificado opcional aprovado. Definir troca de telefone, recuperação excepcional e retenção. Sessão de consumidor com 90 dias de inatividade e máximo de 180 dias. |
| Consumo | Testar políticas parametrizadas e expiração com relógio controlado. | Até três reproduções simultâneas por conta e sem limite rígido de dispositivos cadastrados, conforme a [decisão de identidade](../03-engineering/IDENTITY_AND_ACCESS.md). Falta homologar o prazo do ticket e a troca de telas. Sem regra válida, negar acesso protegido. |
| Degustação | Preparar cenário opcional com dois episódios gratuitos e um protegido, sem duplicar mídia. Manter desligado por padrão. | Produto e direitos definem visitante ou conta, território, janela e seleção por obra. A [amostra futura](backlog/BUNNY_WORK_COLLECTIONS.md) não bloqueia o MVP. |
| Meios e canais | Cartão e boleto apareceram no sandbox consultado. Pix não apareceu na lista desse vendedor. | Conferir meios e compra como convidado por conta e canal. Não prometer Pix, ausência de login ou compra dentro do aplicativo sem evidência e permissão do canal. |

## D1 · Contratos e cenários independentes

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| A01 | Identidade | 5.2, 6.2 | — | Mapear cadastro, recuperação, suspensão, sessões e separação de operador e cliente. | Matriz cobre número novo, existente e perdido, tentativa repetida e revogação, com prova exigida em cada caso. |
| A02 | Comercial | 4.2, 4.7 | — | Descrever oferta, pedido, pagamento, assinatura e direito de acesso como estados distintos. | Tabela relaciona evento, vigência, efeito financeiro e acesso. Marcar decisões pendentes e exemplos de virada do mês. |
| A03 | Acervo | 2.2, 2.5, 3.1 | — | Fixar IDs, origem, licença, categorias extensíveis e correspondência universo, obra, coleção, temporada, episódio e mídia. | Exemplo inclui três episódios, trailer, imagem, legenda, licença expirada e arquivo sem correspondência. |
| A04 | Qualidade | 6.1, 8.1 | — | Preparar bancos descartáveis, relógio e simuladores de pagamento, código, identidade de canal, metadados e vídeo. | Execução repetível sem internet após instalação, com falha se um teste tentar atingir um provedor. Simuladores inacessíveis em produção. |
| A05 | Operação | 6.4, 6.5, 7.6 | — | Inventariar dados, eventos, riscos, responsáveis e metas de recuperação, carga e latência. | Definir medições, limites para interromper o piloto, retenção e ocultação de dados ou identificar decisão pendente com dono. |

## D2 · Funcionalidades isoladas

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| B01 | Clientes | 5.2, 6.3 | A01, A04 | Completar cadastro e entrada web com código simulado, telefone normalizado e sessão por conta. | Apenas a prova válida cria conta. Reenvio não duplica cadastro. Código vencido ou reutilizado falha sem revelar se o cliente existe. |
| B02 | Administração | 6.2, 6.3 | A01, A04 | Verificar origem exclusiva, MFA, permissões por ação e auditoria das funções de operador. | Sessão de cliente não opera o admin. Ação sem permissão falha na API. Ação autorizada registra ator, motivo quando aplicável e horário. |
| B03 | Comercial | 4.4 | A02, A04 | Completar gestão de ofertas versionadas, preço, moeda, universo e elegibilidade no painel. | Alterar o preço cria nova versão e preserva a anterior. Ofertas desativadas ou sem mapeamento válido não geram venda. |
| B04 | Acervo | 2.6, 3.5 | A03, A04 | Verificar árvore persistente, busca por códigos opcionais, tipo, gênero e preparação de lote de 50 obras. | Reimportar o lote não duplica obras. Ausência de código externo é aceita. Conflitos, lacunas e itens sem licença ficam visíveis para revisão. |
| B05 | Operação | 6.5, 7.4, 7.5 | A04, A05 | Implementar correlação de eventos e ensaiar backup separado de cada banco. | Restaurar cópias em destinos vazios, registrar tempos e seguir uma operação sem expor códigos, credenciais ou dados pessoais nos logs. |

## D3 · Ciclos de vida por módulo

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| C01 | Clientes | 5.2, 6.4, 6.7 | B01, B02 | Fechar recuperação, troca de telefone, dispositivos, suspensão, revogação e pedidos de privacidade. | Troca exige nova prova, invalida sessões antigas e preserva o UUID. Suspensão impede reentrada. Solicitação gera protocolo rastreável. |
| C02 | Financeiro | 4.5, 4.6 | B01, B03 | Criar pedido da conta autenticada e exercitar o Checkout Pro simulado pelo backend. | Servidor fixa oferta, preço e moeda. Repetição idempotente mantém um pedido. Retorno do navegador e valor adulterado nunca liberam acesso. |
| C03 | Mídia | 3.5, 3.7, 3.8 | B04, B05 | Completar worker persistente com fila, integridade, reprocessamento e associação das mídias simuladas à árvore. | Reinício no meio de um lote e evento repetido não duplicam anexos. Arquivo inválido ou órfão fica em revisão. Operador pode retomar apenas as falhas. |
| C04 | Autorização | 5.1, 5.3, 5.4, 5.6 | A02, B01, B04 | Unificar decisão por sessão, conta, passe, universo, direitos, território, janela e publicação com estados simulados. | Matriz permite somente o escopo vigente. Licença inválida bloqueia inclusive amostra. Testar dois episódios gratuitos sob configuração de teste e o terceiro bloqueado sem passe. |
| C05 | Canais | 5.2, 6.3 | B01 | Ensaiar links WhatsApp e vínculo Telegram com mensagens e provas sintéticas. | Link sozinho não autentica. Prova expirada ou adulterada falha. Contextos com cookies separados recuperam a mesma conta após vínculo confirmado. |

## D4 · Efeitos de negócio e falhas

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| D01 | Financeiro | 4.6, 4.7, 5.1 | C02, C04, B05 | Ligar webhook verificado, consulta simulada ao provedor, conciliação, assinatura e passe persistido. | Validar assinatura, ambiente, vendedor, referência, moeda e valor. Aprovação concede uma vigência. Duplicata, evento atrasado ou divergente não soma períodos. Recuperar notificação perdida. |
| D02 | Curadoria | 2.5, 3.6, 3.9 | C03, B02 | Completar publicação integral, progressiva e por calendário, suspensão e retirada por direitos. | Dois executores não publicam duas vezes. Respeitar fuso e ordem, revalidar direitos na hora marcada e atualizar vitrine sem build. Restauração não reativa licença vencida. |
| D03 | Player | 5.5, 5.7 | C01, C04 | Entregar reprodução local protegida com autorização curta, limite de sessões, renovação e progresso por conta. | A origem fica oculta. Revogação impede nova autorização. Reconexão respeita simultaneidade. Áudio, legenda e posição são retomados sem cruzar contas. |
| D04 | Operação | 6.6, 7.6 | B05, C03 | Restaurar os bancos em conjunto e reconciliar fila, eventos e referências estáveis entre eles. | Simular falha entre gravações e repetir eventos sem perda ou duplicação. O grafo descreve o catálogo. Apenas o estado transacional autoriza acesso. |

## D5 · Jornada completa em DEV

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| E01 | Experiência | 5.7, 8.1 | C05, D01, D02, D03 | Automatizar login, descoberta, ficha, contratação simulada, acesso, retomada e expiração em desktop e celular. | Com a mesma conta, comprovar bloqueio antes da confirmação, reprodução depois e bloqueio no fim da vigência. Verificar teclado, foco, erros e telas pequenas. |
| E02 | Assinaturas | 4.7, 5.7 | D01, D03 | Cobrir pendência, recusa, renovação, cancelamento, reativação, estorno e contestação conforme a matriz comercial. | Conferir histórico, saldo, vigência e decisão de acesso antes e depois de cada evento. Estado incerto não cria novo direito. Reprocessamento mantém o resultado. |
| E03 | Suporte | 6.5, 6.7, 6.8 | C01, D01, D02 | Consolidar histórico do cliente, pagamentos, conciliação básica, motivos de bloqueio e falhas de publicação. | Operador autorizado explica uma cobrança sem acesso e uma obra retirada, abre protocolo e audita a resolução sem editar um pagamento confirmado. |
| E04 | Confiabilidade | 6.3, 7.3, 7.7 | D02, D03, D04 | Ensaiar carga, limites, falha do worker, perda de dependência, migração e reversão em dados descartáveis. | Comparar tempos e erros com metas de A05. Alertas acionam procedimentos de recuperação. Reversão mantém integridade, nega acesso indevido e permite retomar a fila. |

## D6 · Saída de DEV antes do servidor

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| F01 | Qualidade | 8.1, 8.5, 8.6 | E01, E02, E03, E04 | Consolidar regressão, segurança, acessibilidade, migrações, evidências e manifesto da versão candidata. | Checks obrigatórios verdes no mesmo SHA, sem falha bloqueante ou teste obrigatório omitido. Identificar artefatos por digest e anexar roteiro de reversão. |
| F02 | Homologação | 7.1, 7.2, 7.8 | E01, E02, E03, E04 | Preparar configuração de homologação, matriz de segredos, domínios, callbacks, isolamento e roteiros por provedor, ainda sem conexão. | Revisão comprova separação de produção, dados sintéticos, permissões mínimas, responsáveis, critérios de parada e limpeza por integração. |

**Evidência mínima de DEV** — [QA-001](TESTING_STRATEGY.md), CI do PR, relatório de regressão por ID, banco descartável comprovado e decisões registradas. Incluir `npm run check`, `npm run test:mp`, `npm run typecheck:e2e`, `npm run test:e2e` e `npm run release:manifest` conforme os pré-requisitos de cada suíte. Acrescentar os casos novos de jornada e falha às suítes correspondentes. O comando `npm run test:mp:sandbox` fica fora de DEV isolado.

## H1 · Última fase de integração externa

Entrada comum após F01 e F02 — provisionar o ambiente de homologação separado, aplicar os artefatos identificados, verificar TLS, isolamento, migrações, saúde e recebimento HTTPS. Validar a autorização de cada teste antes de usar o respectivo serviço. Distribuir as linhas abaixo sem encadear fornecedores entre si.

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| G01 | Bunny Stream | 3.7, 5.5 | F01, F02 | Vincular uma coleção por obra em HANA — Testes. Validar indexação, ingestão autorizada, processamento e reprodução protegida. | Uma coleção com três episódios alimenta a árvore correta. Ressincronização não duplica. URL expirada falha e acesso à origem permanece protegido. |
| G02 | WhatsApp | 6.3, 8.3 | F01, F02 | Homologar o canal oficial com modelo aprovado e destinatários de teste autorizados. | Conferir entrega, atraso, reenvio, expiração, limitação e entrada no navegador interno ou externo. |
| G03 | Telegram | 6.3, 8.3 | F01, F02 | Validar a Mini App oficial com conta de teste previamente verificada e vínculo explícito. | Identidade assinada corresponde ao UUID esperado. Repetição inválida, adulteração ou vínculo conflitante não concedem sessão. |
| G04 | Mercado Pago | 4.8, 8.2 | F01, F02 | Reutilizar sandbox alinhado para um pedido criado pelo HANA. Validar retorno, webhook HTTPS assinado e consulta autenticada do pagamento. | Correlacionar pedido, pagamento e decisão da API. Registrar os meios realmente exibidos e a experiência de convidado. Uma preferência isolada não basta. |
| G05 | Metadados | 3.3, 8.4 | F01, F02 | Homologar TVmaze conforme INT-02, verificando licença, atribuição, limites e correspondência. | Candidato sem identificação segura exige revisão. Fonte indisponível preserva edição manual. Metadados não conferem direitos sobre o vídeo. |

## H2 · Homologação conjunta

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| H01 | Jornada | 4.9, 5.8, 8.2, 8.3 | G01, G02, G03, G04 | Exercitar cliente web e acessos via WhatsApp e Telegram com o mesmo passe e uma mídia de teste autorizada. | Pedido autenticado → pagamento de teste verificado → um passe → reprodução e retomada. Validar negação em pendência, recusa e revogação. Documentar limitações do sandbox e regras de compra por canal. |
| H02 | Operação | 7.9, 8.4, 8.7 | G01, G02, G03, G04, G05 | Repetir restauração, conciliação e reversão em homologação. Verificar direitos, suporte, alertas, privacidade, capacidade e custo. | Entregar tempos medidos, divergências resolvidas, roteiro de piloto com limites de parada, responsáveis e evidências por integração. |

**Decisão de saída** — Revisar H01 e H02 com o dono do produto. Impedem o lançamento falhas de autorização ou isolamento, cobrança ou passe duplicado, mídia sem licença, ausência de recuperação demonstrada, regra comercial essencial indefinida ou evidência obrigatória faltante. Se houver falha, corrigir o módulo em DEV, gerar nova versão e repetir os ensaios afetados. Registrar a decisão conforme WBS 8.8.

## P1 · Produção somente com autorização explícita

| ID | Módulo | WBS | Depende de | Tarefa | Critério de aceite |
| --- | --- | --- | --- | --- | --- |
| P01 | Lançamento | 6.1, 8.7, 8.8 | H01, H02 | Após aprovação, promover os mesmos artefatos, configurar segredos e endpoints de produção, HANA — Produção, canais e Mercado Pago. Abrir piloto controlado. | Verificar configuração, HTTPS, webhook, oferta e alertas sem cobrança de ensaio em produção. Monitorar o piloto, interromper e reverter ao atingir os limites de A05. Registrar a decisão de continuidade. |

A aprovação do plano não autoriza ativar produção, cobrar, enviar mensagens, contratar serviços ou publicar mídia. Manter fora do caminho do MVP novos passes, novos universos comerciais, coleta automatizada de vídeos externos, rede social, wiki e análises avançadas.
