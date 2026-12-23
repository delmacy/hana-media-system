# WBS de tarefas de prontidão para produção

**ID:** PLN-005  
**Versão:** 0.1.0  
**Status:** proposta para decomposição  
**Escopo:** planejamento de execução, sem alteração de código, sem criação automática de issues e sem publicação

Este documento desce um nível do [WBS de prontidão para produção](WBS_PRODUCTION_READINESS.md). Cada pacote de trabalho passa a ter tarefas planejáveis, dependências, evidências e critérios de aceite. As linhas abaixo não são tarefas já despachadas: são a unidade mínima para o Product Manager e o planejador aprovarem a próxima onda.

Para executar o trabalho restante por módulo, consulte o [plano de DEV e homologação](MVP_MODULAR_DEV.md), com dependências, critérios de aceite e referências aos códigos deste WBS.

## Regras de abertura

Uma tarefa só pode ser aberta quando houver dono, revisor, dependências resolvidas, base de código identificada e pacote de trabalho preenchido. Nenhuma tarefa deste documento autoriza cobrança real, publicação, uso de credenciais de produção, ingestão de mídias ou raspagem de fontes sem direitos.

### Pacote de tarefa obrigatório

Cada tarefa deve registrar:

- ID, objetivo, dono, revisor e base SHA;
- dependências e módulos afetados;
- entradas, saída esperada e evidências;
- critérios de aceite, testes negativos e plano de rollback;
- riscos, dados sensíveis e decisão que ainda dependa do produto.

O esforço, a data e a pessoa executora só são estimados depois da aprovação do pacote. A execução deve preservar a rastreabilidade requisito → tarefa → evidência → gate.

## Decomposição de tarefas

| WBS | Tarefa planejada | Dependências | Evidência de saída | Gate |
|---|---|---|---|---|
| 1.1 | Aprovar escopo, premissas e não-escopo deste WBS | — | decisão do produto registrada | GATE-WBS |
| 1.2 | Atribuir dono, revisor e substituto para cada pacote | 1.1 | matriz de responsabilidades | GATE-WBS |
| 1.3 | Montar matriz requisito–pacote–tarefa–evidência | 1.1 | matriz versionada | GATE-WBS |
| 1.4 | Fixar Definition of Ready/Done e formato dos pacotes | 1.1 | checklist aprovado | GATE-WBS |
| 1.5 | Definir controle de mudança e política de exceções | 1.1–1.4 | fluxo de aprovação | GATE-WBS |
| 2.1 | Revisar contrato de anexos editoriais e estados | 1.3 | contrato e casos-limite | GATE-MODEL |
| 2.2 | Revisar categorias técnicas e editoriais extensíveis | 2.1 | catálogo de tipos e regra de extensão | GATE-MODEL |
| 2.3 | Revisar rendições, capacidades de provedor e fallback | 2.1 | matriz de capacidades | GATE-MODEL |
| 2.4 | Decidir versionamento, lineage e replay do agregado | 2.1–2.3 | ADR e cenários de replay | GATE-MODEL |
| 2.5 | Fechar evidência de proveniência e direitos | 2.1–2.4 | modelo de evidência | GATE-MODEL |
| 2.6 | Preparar plano de migração e testes de compatibilidade | 2.1–2.5 | plano sem execução em produção | GATE-MODEL |
| 2.7 | Montar pacote de saída do modelo editorial/mídia | 2.1–2.6 | checklist e links de testes | GATE-MODEL |
| 3.1 | Fechar contrato de candidatos de importação | 1.3 | schema, API e exemplos | GATE-DISCOVERY |
| 3.2 | Definir máquina de estados e matriz de transições | 3.1 | estados, eventos e rejeições | GATE-DISCOVERY |
| 3.3 | Aprovar allowlist, termos e limites por fonte | 3.1–3.2 | política de fontes | GATE-DISCOVERY |
| 3.4 | Delimitar fronteira dos adaptadores Telegram/WhatsApp | 3.1–3.3 | contrato de entrada e saída | GATE-DISCOVERY |
| 3.5 | Definir deduplicação, proveniência e replay idempotente | 3.1–3.4 | cenários e invariantes | GATE-DISCOVERY |
| 3.6 | Desenhar revisão de direitos, bloqueio e takedown | 3.2–3.5 | fluxo de revisão | GATE-DISCOVERY |
| 3.7 | Definir fronteira de importação e handoff ao Bunny | 2.5, 3.4–3.6 | diagrama e contrato | GATE-DISCOVERY |
| 3.8 | Preparar matriz de abuso, SSRF, rate-limit e conteúdo | 3.3–3.7 | testes negativos planejados | GATE-DISCOVERY |
| 3.9 | Montar pacote de evidências de discovery | 3.1–3.8 | relatório de gate | GATE-DISCOVERY |
| 4.1 | Confirmar matriz oficial do Mercado Pago | 1.3 | decisão com fontes oficiais | GATE-COMMERCIAL |
| 4.2 | Decidir recorrência, meios, cancelamento, reembolso e chargeback | 4.1 | política comercial aprovada | GATE-COMMERCIAL |
| 4.3 | Definir conta sandbox, variáveis e rotação de segredos | 4.1 | checklist de ambiente sem segredos versionados | GATE-COMMERCIAL |
| 4.4 | Versionar ofertas, preços, moeda e elegibilidade | 4.2 | contrato de oferta | GATE-COMMERCIAL |
| 4.5 | Desenhar orquestração do checkout hospedado | 4.1–4.4 | sequência de checkout | GATE-COMMERCIAL |
| 4.6 | Desenhar inbox, assinatura, idempotência e reconciliação de webhooks | 4.1–4.5 | contrato e matriz de falhas | GATE-COMMERCIAL |
| 4.7 | Definir estados de pagamento e handoff para entitlement | 4.2–4.6 | máquina de estados | GATE-COMMERCIAL |
| 4.8 | Planejar homologação ponta a ponta no sandbox | 4.3–4.7 | roteiro e evidências esperadas | GATE-COMMERCIAL |
| 4.9 | Montar pacote comercial e decisão de prontidão | 4.1–4.8 | relatório de gate | GATE-COMMERCIAL |
| 5.1 | Definir entitlement por universo e coleção | 2.1, 4.7 | política de elegibilidade | GATE-ACCESS |
| 5.2 | Fechar matriz de sessão, conta, assinatura e expiração | 5.1 | matriz de acesso | GATE-ACCESS |
| 5.3 | Mapear obra, universo, amostra grátis e restrições | 5.1–5.2 | regras de catálogo | GATE-ACCESS |
| 5.4 | Definir decisão única de acesso e motivos de negação | 5.1–5.3 | contrato de autorização | GATE-ACCESS |
| 5.5 | Planejar autorização temporária de playback | 5.4, 3.7 | sequência e TTLs | GATE-ACCESS |
| 5.6 | Fechar política dos episódios de degustação | 5.3–5.5 | decisão de produto | GATE-ACCESS |
| 5.7 | Preparar testes de permissão, expiração e revogação | 5.2–5.6 | matriz de testes | GATE-ACCESS |
| 5.8 | Montar pacote de acesso | 5.1–5.7 | relatório de gate | GATE-ACCESS |
| 6.1 | Definir configuração, segredos e separação de ambientes | 4.3, 5.4 | inventário sem valores secretos | GATE-OPS |
| 6.2 | Fechar acesso administrativo, MFA e auditoria | 5.4 | matriz de controles | GATE-OPS |
| 6.3 | Planejar hardening HTTP, SSRF, limites e abuso | 3.8, 6.1 | checklist técnico | GATE-OPS |
| 6.4 | Fechar privacidade, direitos, retenção e takedown | 3.6, 6.1 | política e responsáveis | GATE-OPS |
| 6.5 | Definir logs, métricas, alertas e correlação | 4.6, 5.4, 6.1 | catálogo de observabilidade | GATE-OPS |
| 6.6 | Escrever runbooks de falha, reconciliação e rollback | 6.1–6.5 | runbooks revisados | GATE-OPS |
| 6.7 | Modelar casos de suporte e escalonamento | 4.7, 5.4, 6.6 | matriz de suporte | GATE-OPS |
| 6.8 | Montar pacote de segurança e operação | 6.1–6.7 | relatório de gate | GATE-OPS |
| 7.1 | Separar ambientes, dados e permissões de staging | 6.1 | matriz de ambientes | GATE-STAGING |
| 7.2 | Planejar DNS, TLS, ingress e limites de rede | 7.1 | diagrama de exposição | GATE-STAGING |
| 7.3 | Fechar pipeline de build, migração e release | 7.1–7.2 | fluxo de release | GATE-STAGING |
| 7.4 | Definir backup e restauração do PostgreSQL | 7.1–7.3 | RPO/RTO e roteiro | GATE-STAGING |
| 7.5 | Definir backup e restauração do Neo4j | 7.1–7.3 | RPO/RTO e roteiro | GATE-STAGING |
| 7.6 | Ensaiar restauração integrada e consistência | 7.4–7.5 | evidência de ensaio | GATE-STAGING |
| 7.7 | Estimar capacidade, custos e limites de mídia | 3.7, 7.1–7.6 | planilha de capacidade | GATE-STAGING |
| 7.8 | Definir smoke test de staging e critérios de parada | 7.3–7.7 | roteiro de smoke | GATE-STAGING |
| 7.9 | Montar pacote de staging | 7.1–7.8 | relatório de gate | GATE-STAGING |
| 8.1 | Montar matriz de regressão por domínio | 2.7, 3.9, 4.9, 5.8, 6.8, 7.9 | matriz executável | GATE-RC |
| 8.2 | Planejar jornada comercial completa no sandbox | 4.8, 5.8 | roteiro com evidências | GATE-RC |
| 8.3 | Planejar validação dos canais e playback | 5.5, 7.8 | matriz de dispositivos/canais | GATE-RC |
| 8.4 | Planejar homologação de discovery e revisão de direitos | 3.9, 6.4 | amostras e critérios | GATE-RC |
| 8.5 | Classificar falhas de CI e definir bloqueadores | 8.1–8.4 | triagem assinada | GATE-RC |
| 8.6 | Preparar release candidate e checklist de saída | 8.1–8.5 | pacote RC | GATE-RC |
| 8.7 | Definir piloto controlado, métricas e rollback | 8.6 | plano de piloto | GATE-RC |
| 8.8 | Registrar decisão de lançamento ou retorno | 8.6–8.7 | decisão formal | GATE-RC |

## Primeira onda autorizável

Depois da aprovação de `GATE-WBS`, a primeira onda pode abrir apenas `1.1–1.5`, `2.1–2.3`, `3.1`, `4.1` e `6.1`. As demais tarefas aguardam suas dependências. Esta restrição evita que uma decisão de produto, de direitos ou de pagamento seja implicitamente assumida por uma implementação.

## Gate comercial: fontes de decisão

O pacote do Mercado Pago deve comparar a capacidade documentada com a decisão do produto, sem tratar a documentação como aprovação de produção:

- [Checkout Pro — visão geral](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/overview);
- [Notificações de pagamentos](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/payment-notifications);
- [Assinaturas](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview).

O adaptador atual é sandbox e não autoriza cobrança real. O aceite só ocorre quando recorrência, cancelamento, reembolso, chargeback, reconciliação e handoff de entitlement estiverem decididos e demonstrados em ambiente descartável.

## Não-escopo desta decomposição

Este WBS não cria issues, não atribui pessoas, não estima datas, não publica o site, não faz deploy, não usa credenciais reais, não ingere vídeos e não implementa scrapers. Essas ações exigem um pacote aprovado e um novo despacho explícito.
