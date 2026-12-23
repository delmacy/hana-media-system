# HANA Media System — Disaster Recovery

**ID:** INF-DR-001
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline de continuidade e recuperação; objetivos, ferramentas e procedimentos sujeitos a homologação, sem backup ou restore executado.
**Referências:** [Infrastructure](INFRASTRUCTURE.md), [Network Topology](NETWORK_TOPOLOGY.md), [Deployment](DEPLOYMENT.md), [Security](SECURITY.md), [Performance Budget](PERFORMANCE_BUDGET.md), [Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md), [Data Architecture](../03-engineering/DATA_ARCHITECTURE.md), [Media Architecture](../03-engineering/MEDIA_ARCHITECTURE.md), [Payment Architecture](../03-engineering/PAYMENT_ARCHITECTURE.md), [Testing Strategy](../05-planning/TESTING_STRATEGY.md).

## 1. Escopo e princípios
Recuperar HANA após perda de VPS, volume, banco, release, credenciais ou fornecedor. Hostinger única inicialmente: ponto único de falha, não HA. PostgreSQL autoridade transacional, grafo autoridade descritiva do catálogo, Bunny Stream mídia externa, provedores externos fatos financeiros e de processamento. GitHub fonte canônica de código/especificação e registry imagens por digest. Backup não equivale a replicação, snapshot local, rollback de imagem ou alta disponibilidade. Nenhum dado produtivo no repositório público. Não restaurar uma base desatualizada e liberar imediatamente acessos, pagamentos, jobs e publicação. Recuperar fatos externos e consistência antes de reabrir operações afetadas. Conteúdo e masters somente próprios/licenciados e conforme direitos. IDs DR-nnn controles/runbooks e DRT-nnn testes propostos, sem renumerar IDs INF, SEC, QA ou LT.

## 2. Objetivos de recuperação e prioridades
RPO é perda máxima de dados tolerada em tempo; RTO é tempo desde interrupção até restauração do serviço definido, incluindo detecção, provisionamento, transferência, restore, reconciliação e validação. Metas iniciais, não SLA:
| Domínio | RPO alvo | RTO alvo |
|---|---|---|
| PostgreSQL | <=1h | dentro do RTO conjunto de 4h |
| Grafo canônico | <=1h desejado, condicionado à estratégia/edição | dentro do RTO conjunto de 4h |
| App/config versionada | última release aprovada disponível | dentro do RTO conjunto de 4h |
| Mídia e objetos | política de masters, direitos e inventário | depende da perda, volume e provedor |
| Sessões e credenciais | revogação/rotação prevalece sobre restore antigo | reautenticação segura |

RPO por domínio e ponto recuperável de fato; não prometer zero perda financeira por backup. Eventos externos podem recuperar parte dos fatos, não todos dados internos. RTO conjunto plano de controle <=4h preliminar, não quatro horas independentes por fase. Medir RPO/RTO fim a fim incluindo atraso de archive, envio, disponibilidade de chaves/registry/DNS e revisão. Se Community não atender RPO grafo sem indisponibilidade inaceitável, escolher estratégia consistente testada, edição/provedor alternativo ou negociar objetivo com responsável antes do lançamento; nunca declarar cumprido automaticamente. Prioridade: contenção/segurança, identidade e financeiro, direitos/publicação/playback seguro, catálogo e navegação, ingestão e jobs não críticos, analytics.

## 3. Inventário e dependências
| ID | Ativo | Autoridade e recuperação |
|---|---|---|
| DR-001 | Código e IaC/Compose | GitHub + cópia de referência independente conforme risco; release manifest e commits |
| DR-002 | Imagens OCI | registry, digests da versão corrente/anterior, retenção; reconstrução controlada se indisponíveis |
| DR-003 | PostgreSQL/VOL-001 | backup físico/WAL/PITR e export lógico complementar |
| DR-004 | Grafo/VOL-008 | dump consistente e load ou mecanismo online suportado; journal opcional a validar |
| DR-005 | Bunny | inventário de assets, referências, direitos, masters autorizados e restauração separada |
| DR-006 | DNS/TLS e proxy | configuração versionada, credenciais protegidas, reemissão/recuperação |
| DR-007 | Secrets e chaves | inventário e custódia independente, recuperação/rotação, nunca Git |
| DR-008 | Pagamentos/canais | referências e eventos, consulta autenticada e reconciliação |
| DR-009 | Evidências/audit | logs mínimos protegidos, retenção definida, evidência de incidente |

Backup externo RES-009 independente da VPS, preferencialmente conta/credencial distinta dos recursos produtivos e da mídia. Não fazer backup de cache descartável, fixtures ou binários redundantes sem finalidade. Configuração PostgreSQL/Neo4j/host, roles e migrações explicitamente recuperáveis; backup de dados não captura toda configuração externa. Inventário de owner, versão, formato, localização lógica, frequência, dependência, retenção e custo. Não divulgar nomes reais de buckets, IPs, secrets, caminhos privilegiados ou dados de clientes no repo.

## 4. DR-003 PostgreSQL
Estratégia candidata: ferramenta de backup físico compatível com versão (pgBackRest ou equivalente a selecionar), backup-base consistente e arquivamento contínuo de WAL em storage externo criptografado; validar cadeia completa e PITR. Frequência inicial proposta: base semanal + diferencial/incremental diário se ferramenta suportar, WAL contínuo com política de archive timeout e monitoramento para RPO <=1h, não apenas confiar no horário do cron. Backup lógico complementar (pg_dump e roles/config relevantes) conforme necessidade para portabilidade, não substitui cadeia PITR. Proteger permissões e credenciais, não rodar app como superuser. Backup de cluster não significa backup de config editada fora do banco; Git/config segura e inventário separados.
Monitorar último backup íntegro, último WAL efetivamente externo/restaurável, gaps, timeline, tamanho, disco, retenção e falhas. WAL pode ocupar disco se archive falha; alertar, não apagar arquivos manualmente. Validar checksums/manifests e restaurar periodicamente em instância isolada de versão compatível. PITR seleciona instante/LSN/timeline com análise de corrupção e eventos externos; não sobrescrever volume original sem evidência e autorização. Separar restore físico de upgrade de versão; testar migrações após recuperação, preservar histórico de pagamentos e auditoria.

## 5. DR-004 Grafo
Neo4j Community candidato: dump/load nativos requerem DBMS offline; online backup nativo Enterprise, conforme documentação oficial. Não copiar volume ativo arbitrariamente nem tratar export genérico de Cypher como backup consistente. Baseline piloto: janela controlada de manutenção, parar novas mutações/worker de projeção, drenar ou registrar pendências, dump consistente com versão fixada, manifest/checksum, enviar externamente e validar load/consistency check em volume novo. Frequência inicialmente diária como hipótese de piloto; sem journal durável a perda possível pode chegar ao intervalo entre dumps mais atraso/falhas, logo não atende por si RPO 1h. Medir downtime e tamanho do dump/restore com dataset representativo. Preservar UUIDs, constraints/indexes, revisões, tombstones, outbox e configuração/identidade técnica recuperável. Recriar índices se necessário, medir tempo antes de abrir consultas.
Alternativas a avaliar antes de produção: (A) Community + journal durável e reconstruível de mutações canônicas com cobertura, ordem, idempotência, checkpoints, armazenamento independente e testes de replay; outbox dentro do mesmo grafo perdido não basta, cópia externa com lag monitorado, se exigir garantia de durabilidade antes de ACK definir protocolo explícito; não transformar espelho SQL em autoridade concorrente; (B) edição Enterprise ou serviço gerenciado com backup online suportado e contrato validado; (C) aceitar RPO/janela diferente mediante decisão explícita se risco e negócio permitirem. Não assumir snapshot de storage online consistente sem suporte do fornecedor e restore validado. Journal é proposta, não implementado; espelho seletivo WorkRef/SeasonRef/EpisodeRef não reconstrói catálogo inteiro. Seleção condicionada também a RBAC, custos, licença e performance.

## 6. DR-010 Backups externos e retenção
Política candidata 3-2-1: dados ativos + duas cópias quando viável, dois meios/domínios de falha e uma cópia externa, com versão/imutabilidade ou proteção contra exclusão quando suportadas. Backup storage separado, credencial de gravação limitada sem poder de apagar histórico quando possível, identidade de restore distinta, MFA/rotação e chaves fora do host. Criptografia em trânsito e repouso, checksum de artefato e manifest autenticado, validação de cadeia e cópia externa concluída antes de declarar sucesso. Não confiar em snapshot do mesmo provedor como única cópia. Retenção inicial candidata: 7 pontos diários, 4 semanais, 3 mensais; WAL/base/diferenciais e journals retidos como cadeias completas necessárias para pontos de recuperação, não limpar por calendário isolado. Prazos reais por RPO, custo, contrato, privacidade, obrigações fiscais e direitos; não aprovar retenção indefinida. Testar acesso às chaves e restore após perda do host/conta, não guardar chave junto da única cópia. Alertas externos de backup atrasado/falho e disco. Rotação segura, sem exclusão automática de última cadeia válida. Dados de teste sintéticos; restauração real apenas ambiente privado e autorizado. Não enviar backups reais para artifacts públicos do GitHub Actions.

## 7. DR-011 Manifesto de recuperação e coordenação dos bancos
Cada conjunto de backup registra backupSetId, ambiente, instante UTC, versão/edição dos SGBDs, formato, commit/digests, revisões de schema/migrations, IDs de artefatos, tamanho/checksum, ponto SQL (LSN/timeline/instante quando disponível), ponto grafo (revisão/checkpoint/transaction marker suportado), checkpoints e lag de projeções nos dois sentidos, watermark de inbox/outbox e resultado da verificação. Guardar manifest seguro junto às cópias e cópia de catálogo de backup independente. Não representar timestamps semelhantes como transação distribuída.
Checkpoint lógico coordenado candidato: pausar novas mutações de catálogo/publicação, drenar ou registrar filas e versões, registrar cut/checkpoints, produzir artefatos com mecanismo consistente de cada banco, liberar operação e medir impacto. Não necessariamente pausar pagamentos recebidos; inbox durável ou indisponibilidade controlada com retry do provedor; não ACK sem persistência. Para restore em instantes diferentes: congelar side effects, identificar divergências por UUID/revision/tombstone e autoridade de campo, recuperar eventos/journal externos quando disponíveis, reconstituir projeções a partir da autoridade recuperada, não replicar estado obsoleto de volta como fato novo. Se fato canônico posterior não recuperável, marcar exceção, não inventar dado. Não excluir refs SQL com histórico, nem ressuscitar entitlement, rights, conta removida ou mídia retirada. Reconciliar grants, publicação e estado atual de direitos antes de autorizar. Registrar pontos efetivamente recuperados e perda estimada por domínio. Revogar sessões antigas/restauradas e invalidar desafios pendentes conforme política; verificar alterações de identidade posteriores. Links CDN já emitidos podem valer até TTL; se incidente requer, rotacionar/revogar mecanismo suportado e medir impacto, sem promessa de revogação instantânea.

## 8. DR-012 Runbook de perda total da VPS
1. Declarar incidente, registrar hora, owner, escopo e evidência protegida; distinguir indisponibilidade simples, corrupção e comprometimento. Isolar host antigo; impedir split brain e dois workers enviando efeitos. Se comprometido, preservar evidência e rotacionar credenciais em ambiente confiável.
2. Selecionar release e pontos de recuperação íntegros, obter manifests, backups e chaves por procedimento autorizado. Provisionar host limpo compatível, redes privadas, firewall, TLS, volumes novos e monitoramento. Sem portas públicas de DB.
3. Pull imagens por digest da release compatível, recuperar configuração sem segredos no Git. Restaurar PostgreSQL e grafo em redes isoladas, validar integridade, constraints, versão/schema, índices e checksums; aplicar somente migrações revisadas compatíveis.
4. Manter ingress em manutenção/ambiente restrito e workers com side effects suspensos; não processar outbox antigo automaticamente. Reconciliar catálogos, refs, tombstones e checkpoints. Verificar direitos/publicação e ausência de grants indevidos.
5. Consultar provedores autenticados e reconciliar pagamentos, chargebacks, cancelamentos e ciclos, eventos duplicados e atrasados, estado de mídia e referências; revalidar identidade/sessões. Não reenviar OTP, notificações, criar checkout, cobrar, apagar asset ou republicar automaticamente a partir de jobs antigos. Resolver incerteza ou bloquear item/conta afetado conforme política e evidência, sem revogar direitos válidos indiscriminadamente.
6. Smoke interno e E2E de leitura, login, pagamento simulado isolado, autorização negativa/positiva com fixture e progresso; nenhum mock ou cobrança de teste em produção. Verificar release, firewall, DNS/TLS, callbacks, filas, backup e alertas. Autorizar abertura gradual por responsável, monitorar e reativar jobs por tipo com dedupe/reconciliação.
7. Cutover DNS/endpoint, conferir resolução, propagação, cert e webhooks; não apontar simultaneamente para dois primários com writes. Registrar RPO/RTO reais, indisponibilidade, dados não recuperados, riscos e postmortem. Manter backup novo verificado, retomar política regular.
Se não houver backup íntegro/chave ou recuperação exceder alvo, declarar incidente prolongado, preservar fatos financeiros, manter recursos afetados fechados; não prometer recuperação impossível. DNS, registry e GitHub podem também falhar; manter runbook e manifesto de recuperação acessíveis fora do host. Não automatizar ações irreversíveis sem aprovação.

## 9. DR-013 Recuperação parcial e degradação
| Falha | Comportamento |
|---|---|
| container web/API | restart/health; rollback compatível dos digests se release defeituosa |
| worker | persistir filas, lease/timeout, retomar idempotente, reconciliar efeitos externos incertos |
| PostgreSQL indisponível | impedir novas autorizações, contratos e mutações dependentes; não usar grafo como entitlement |
| grafo indisponível | degradar catálogo e impedir criação/publicação dependente; financeiro e playback existente seguro podem continuar via SQL se política/refs/direitos permitirem |
| projeção atrasada | bloquear novas operações dependentes, filtrar descoberta por direitos SQL, alertar e reconciliar |
| Bunny indisponível | informar falha de reprodução/ingestão, preservar progresso; sem fallback público |
| pagamento indisponível | checkout/renovação pendentes, não conceder acesso por callback, preservar vigência contratada válida |
| mensageria indisponível | método alternativo verificado se disponível; fila/retry permitido, não reenviar OTP expirado |
| disco cheio | bloquear operações que agravem, preservar integridade, ampliar/limpar somente por procedimento seguro |
| segredo comprometido | revogar/rotacionar, revisar sessões e efeitos; não restaurar segredo comprometido |
Rollback de app não é restore de dados; expand/contract, compatibilidade de ambos bancos e manifesto. Nunca down migration destrutiva automática. Restore parcial não libera efeitos externos até reconciliação. Monitorar e comunicar limitações ao consumidor.

## 10. DR-014 Mídia, imagens e direitos
Metadados não recuperam binário removido. Inventário de MediaAsset, provider namespace/ref, checksum quando disponível, tamanho, versão, direitos e localização autorizada de master. Política de retenção de masters/cópias independentes por contrato, custo e escala, a selecionar; não manter acervo na VPS. Replicação CDN não equivale a backup independente. Se asset desaparece, suspender reprodução/publicação afetada, consultar provedor, restaurar master autorizado em novo asset, validar encoding, tracks, duração/timeline, qualidade e direitos, trocar referência ativa transacionalmente, preservar Episode UUID/progresso conforme compatibilidade. Não recuperar mídia expirada/revogada contra licença. Backup de imagens/objetos e metadados com procedência. RTO audiovisual depende de capacidade de upload/encoding e volume; não prometer 4h para reconstruir acervo inteiro. Calcular tempo mínimo de transferência e validar custo/limites. Sem recuperação de fonte não autorizada.

## 11. DR-015 Reconciliação financeira e de canais
Reconsultar fatos externos após ponto recuperado com janela sobreposta/cursor conforme provedor; autenticar, validar merchant, intent, valor/moeda, ciclo e semântica; dedupe de evento e efeito, transação SQL conforme ARQ-09. Reconstituir fatos confirmados faltantes por evidência, tratar pagamentos sem conta/intent e divergências em fila de revisão; não marcar pago manualmente sem prova nem repetir cobrança. Estornos/disputas e revogações posteriores não podem ser esquecidos por PITR. Proteger cliente de duplicidade e preservar direitos válidos; revisar casos ambíguos. Reconciliar estado de cancelamento e entrega de notificações quando disponível, expirar desafios, não disparar outbox histórico automaticamente. Verificar webhook endpoints e secrets, reconfigurar se host/domínio mudou. Provedores podem limitar histórico/replay, registrar lacunas e procedimento humano. Segurança e LGPD na evidência.

## 12. DR-016 Automação, GitHub Actions e testes
QA-001 obrigatório desde EP-00. CI de PR executa regressão de integridade e migrações dos dois SGBDs reais descartáveis, replay/dedupe, falha entre commits e compatibilidade de schema conforme fatias implementadas. extended-validation.yml (nome previsto) roda restore completo sintético, carga de backup e cenário de host perdido em runner isolado/ambiente dedicado, manual/agendado conforme capacidade. Sem credenciais de produção, dados reais, cobrança real, acesso a storage produtivo ou permissões destrutivas no PR. Teste operacional de restauração de backup real em ambiente privado separado, autorizado, sem publicar dados/artefatos sensíveis; não confundir CI sintética com evidência de recuperabilidade real.
| ID | Cenário | Resultado esperado |
|---|---|---|
| DRT-001 | backup SQL + WAL e PITR fixture | restaurar ponto selecionado, constraints/fatos válidos |
| DRT-002 | dump/load grafo | UUID, relações, índices/constraints e outbox recuperados |
| DRT-003 | corrupção/artefato incompleto/chave ausente | detectar e rejeitar, usar cadeia válida |
| DRT-004 | restore SQL mais recente que grafo e inverso | reconstruir projeções, detectar gaps, sem conceder acesso indevido |
| DRT-005 | crash entre commits/ACK | replay idempotente, nenhum efeito duplicado |
| DRT-006 | pagamento confirmado ou estornado depois do backup | reconciliar fatos, direito correto |
| DRT-007 | asset ausente ou licença expirada | bloquear, recuperar somente autorizado |
| DRT-008 | sessão/identidade revogada depois do backup | impedir restauração de acesso antigo |
| DRT-009 | perda de host e cutover simulado | reconstrução por Git/registry, TLS/rede e smoke |
| DRT-010 | rollback app e migrations de ambos bancos | compatibilidade ou bloqueio seguro |
| DRT-011 | backup sob carga e falha de archive | medir impacto, lag, disco e alertas |
| DRT-012 | retenção/rotação e perda de conta/chave | preservar cadeias válidas, acesso de emergência testado |

Proposta: smoke de restore sintético em CI conforme implementação; exercício completo periódico mensal e após mudança de SGBD/backup/migrations críticas; teste operacional privado antes do lançamento e periodicamente conforme risco. Frequências pendentes de aprovação e custo. Evidências commit/digest, ambiente, edição, dataset, tamanho, ponto de recuperação, duração por fase, RPO/RTO efetivos, asserts, erros e responsável; NOT_IMPLEMENTED/NOT_TESTED/PASS/FAIL/BLOCKED. Falha em teste obrigatório impede merge/promoção conforme QA-001; não marcar PASS sem execução, não mascarar falhas. Restore que excede objetivo gera ação e reavaliação, não afirmação de SLA. Scripts devem exigir confirmação/guardrails de ambiente para operações destrutivas.

## 13. Gate, responsabilidades e pendências
Responsável operacional autoriza incidente, restore, cutover e reabertura; operador de banco executa recuperação, financeiro reconcilia, responsável editorial/direitos valida mídia/publicação, segurança controla credenciais e evidência, agentes desenvolvem scripts e testes sem acesso produtivo autônomo. Mesma pessoa pode acumular papéis, trilha auditada. EP-00 estrutura scripts/CI e fixtures; EP-03 grafo/SQL e projeções; EP-04 financeiro e entitlement; EP-05 provedores; EP-06 teste de restore, carga e perda de host; EP-07 operação. Gate produção: backup externo verificado de ambos, edição/estratégia grafo compatível com RPO aprovado, chaves acessíveis, restore de versão real comprovado, reconciliação, DNS/TLS e rollback, monitoramento externo e responsáveis. Pendentes: storage e ferramenta, versões/edição grafo, estratégia de journal/backup online ou ajuste de RPO, retenção, custos, política masters, credenciais, frequência de exercício, orçamento e evidências. Nenhum servidor, backup, workflow executável, restore, teste ou contrato criado por este documento.

## 14. Referências
Consultadas em 2026-12-11, revalidar versões selecionadas:
- PostgreSQL continuous archiving and PITR: https://www.postgresql.org/docs/current/continuous-archiving.html
- Neo4j offline backup: https://neo4j.com/docs/operations-manual/current/backup-restore/offline-backup/
- Neo4j online backup: https://neo4j.com/docs/operations-manual/current/backup-restore/online-backup/
- Neo4j restore dump: https://neo4j.com/docs/operations-manual/current/backup-restore/restore-dump/
- Neo4j backup planning: https://neo4j.com/docs/operations-manual/current/backup-restore/planning/

## Ensaio local de recuperação conjunta · PLN-007 B05 e D04

Após instalar as dependências e compilar o monorepo, executar em um host Linux de desenvolvimento descartável com Docker local e as mesmas imagens do Compose já instaladas. O fluxo de validação estendida também executa o ensaio.

```sh
NODE_ENV=test APP_ENV=test npm run test:restore:dev
```

O [ensaio](../../scripts/dev-restore.mjs) cria origem e destino com nomes aleatórios, portas efêmeras no loopback e senhas geradas para o processo. Não aceita endereços, arquivos de backup, credenciais de serviço ou destinos externos. São usadas apenas cópias sintéticas. A identificação da execução correlaciona as etapas e os tempos sem registrar conexões ou conteúdo das bases.

1. Migrar os dois bancos novos e gravar uma obra no grafo. Aplicar o primeiro evento no SQL e simular interrupção antes de reconhecer o recebimento. Gravar a revisão 2 somente no grafo.
2. Gerar o arquivo PostgreSQL em memória com `pg_dump`. Parar o Neo4j Community para obter o dump nativo em volume temporário.
3. Carregar o grafo em outro volume e restaurar o SQL em uma instância vazia com `pg_restore` transacional. Confirmar revisões divergentes antes de projetar.
4. Reexecutar a fila até convergir. Exigir dois eventos únicos aplicados, revisão 2 no SQL, fila vazia após repetição e nenhum passe gerado.
5. Remover apenas recursos criados pela execução. Se houver erro de limpeza, conferir os nomes com o identificador da execução antes de qualquer intervenção.

O tempo medido de recuperação começa no carregamento do grafo e inclui inicialização do destino e reconciliação. Volume reduzido, credenciais descartáveis e cópias locais não permitem inferir RPO ou RTO de produção. Continuam necessários ensaios de restauração de cópias externas protegidas, retomada das integrações e medição com a carga prevista em homologação.
