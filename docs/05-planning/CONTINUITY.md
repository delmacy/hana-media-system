# GOV-CONT-006 · Entrega contínua do MVP HANA

Decisão do proprietário de 19/12/2026, válida da Sprint 006 até o fim do MVP aprovado ou revogação. O coordenador pode aprovar planos técnicos, iniciar e encadear sprints, delegar, corrigir, abrir PRs e integrar após CI sem votos rotineiros do PO. Substitui a parada da 005 e exigências anteriores de nova aprovação para essas operações. As decisões de produto vigentes e controles de segurança continuam válidos.

## Procedimento de retomada

1. No início de cada turno, conferir origin/main, runs, tarefas, PRs, verificações, reservas e capacidade. Recuperar o run existente por ID. Usar uma única coordenação e uma sprint ativa. Se a anterior fechou, iniciar a próxima elegível no mesmo turno. Criar HANA-SPRINT-NNN com objetivo, base, issue e decisão. Confirmar o recibo antes de sair. Nunca repetir envio de resultado desconhecido.
2. Produto compara a jornada ao MVP. PM detalha dependências, especialistas, arquivos, locks, testes e orçamento. Guardião valida. Coordenador aprova dentro do escopo. Usar Codex, no máximo dois executores, quatro itens liberados e um serviço local. Aplicar WORKTREE_POLICY e validar pacotes antes e depois. Referência inicial de até 330 minutos de esforço por sprint, incluindo até 60 de correções. Planejar recortes menores se preciso, sem aumentar gastos ou reiniciar contadores de defeito. Sem compra de créditos ou chamadas pagas adicionais.
3. Até duas correções por nó de 15 minutos cada, com diagnóstico, teste de regressão, saldo e revisão independente da versão. Persistindo o defeito, bloquear o item, preservar evidências e avançar itens independentes. Não contornar testes, alterar requisitos ou repetir às cegas.
4. Integrar somente via PR com checks obrigatórios verdes no SHA atual, QA e segurança nos fluxos sensíveis. Conferir CI da main, registrar evidências e reconciliar issue, orçamento e pendências. Jamais chamar um mock de produção. Após cada entrega, atualizar o painel pelo procedimento abaixo e já preparar o próximo run sem esperar intervenção.
5. Prioridade após [S006](sprints/SPRINT-006/PLANNING.md) conforme dependências reais: progresso por conta, login web, catálogo conectado, jornada simulada completa, operação administrativa, ciclo de assinatura e homologação autorizada. Podem ser divididos e reordenados. Sem ampliar o MVP. Se tudo depender de uma decisão, apresentar um único resumo com alternativas e impacto. Pausar apenas o afetado. Nova despesa, alteração de escopo, risco não coberto, produção, cobranças, envios reais, publicação externa, credenciais reais e operações destrutivas continuam reservadas ao proprietário.

## Painel por entrega

O coordenador mantém scope-status.json com SHA integrado, CI, data, cinco campos executive, evidências, lacunas e gates. Executar node scripts/render-scope.mjs e node scripts/render-scope.mjs --check. Incluir os dois arquivos gerados no PR de acompanhamento. Este PR não dispara outra atualização de acompanhamento. ACEITO exige evidência integral do módulo. Registrar no Orca o próximo ID ou motivo concreto da espera.

## Triagem de 19/12 · oito issues e oito rascunhos

| Issue | PR | Encaminhamento |
|---|---|---|
| #118 | #109 | Seis revisões marcadas. Separar oferta, transferências, progresso, worker, pagamento e administração. Comparar com S003–005 e remapear migrações antes de extrair. Não integrar em bloco. |
| #85 | — | Validar regressão de botões junto ao frontend. O #87 também altera navegação e exige escopo separado. |
| #83 | #84 | Preservar protótipo circular. Extrair só a UI após contrato de progresso. Excluir workflows antigos. |
| #81 | #82 | Inventário coberto em parte pela S001. Comparar player com protótipo antes de portar mudanças visuais. |
| #79 | #80 | Conflito no registro. Manter como referência histórica, usar Pages para protótipos. |
| #77 | #78 | Somente DEV, validar licença antes de adotar amostra longa. Não bloqueia S006. |
| #75 | #76 | Conflito. Manter isolado até decisão do provedor. Não substituir o pagamento sintético. |
| #73 | — | Conferir lacunas dos mocks Bunny e pagamentos contra EP-05. |
| — | #87 | Separar filtros e navegação dos arquivos transversais. Testar com catálogo conectado. |
| — | #1 | Conflito. Fundação já aceita. Conferir diferenças residuais antes de encerrar. |

Nenhum rascunho foi aceito por esta triagem.
