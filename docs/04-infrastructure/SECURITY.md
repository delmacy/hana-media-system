# HANA Media System — Security Architecture

**ID:** INF-SEC-001
**Versão:** 0.1.0
**Data:** 2026-12-11
**Status:** baseline de segurança proposta; nenhum controle implementado ou homologado.
**Referências:** [Infrastructure](INFRASTRUCTURE.md), [Network Topology](NETWORK_TOPOLOGY.md), [Deployment](DEPLOYMENT.md), [Identity and Access](../03-engineering/IDENTITY_AND_ACCESS.md), [Data Architecture](../03-engineering/DATA_ARCHITECTURE.md), [Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md), [Media Architecture](../03-engineering/MEDIA_ARCHITECTURE.md), [Content Ingestion](../03-engineering/CONTENT_INGESTION.md), [Channel Gateway](../03-engineering/CHANNEL_GATEWAY.md), [Payment Architecture](../03-engineering/PAYMENT_ARCHITECTURE.md).

## 1. Escopo e invariantes
Defesa em profundidade, menor privilégio, deny by default, minimização, segurança verificável e recuperação. Hostinger, seis containers centrais, PostgreSQL transacional, grafo canônico do catálogo (Neo4j candidato), Bunny Stream, canais oficiais e ambientes segregados. Repositório público não contém secrets, PII de clientes, mídia privada ou evidência sensível. Nenhuma certificação ou proteção absoluta prometida. Conteúdo próprio/licenciado, distribuição conforme direitos. IDs SEC-nnn controles, THR-nnn ameaças e ST-nnn testes, propostos; preservar demais IDs. Segurança integra critérios de aceite e PR, não etapa isolada.

## 2. Modelo de ameaças
Ativos: conta, sessão, OTP, identidade externa, financeiro, entitlement, catálogo, mídia, direitos, credenciais, código, imagens OCI, DNS, backup e auditoria. Fronteiras: internet/Traefik/web/API; API/worker/SQL/grafo; CDN; webhooks; CI/registry/deploy; gestão privada; backup externo. Atores: consumidores, operadores, admins, agentes, serviços, provedores e terceiros comprometidos. Dados externos não são instruções confiáveis.

| ID | Ameaça | Controles |
|---|---|---|
| THR-001 | apropriação de conta, número reciclado, replay | SEC-004/005 |
| THR-002 | IDOR, privilégio indevido | SEC-006/007 |
| THR-003 | SQL/Cypher injection, XSS, CSRF, SSRF | SEC-008/009/010 |
| THR-004 | pagamento falso/duplicado/fora de ordem | SEC-011 |
| THR-005 | mídia exposta, bypass de autorização | SEC-012 |
| THR-006 | divergência grafo/SQL e projeção obsoleta | SEC-013 |
| THR-007 | secrets, banco e backup vazados | SEC-001/002/003/014 |
| THR-008 | dependência, CI ou agente comprometido | SEC-015/016 |
| THR-009 | DoS e exaustão de consultas/recursos | SEC-017 |
| THR-010 | perda, corrupção, ransomware | SEC-018 |
| THR-011 | exposição de PII, abuso de suporte | SEC-019 |
| THR-012 | incidente não detectado | SEC-020 |

Revisar ameaças quando mudar fronteira, permissão, provedor, fluxo de pagamento, query engine ou ferramenta. Riscos residuais registrados com owner, mitigação e revisão.

## 3. SEC-001 Host / SEC-002 Containers / SEC-003 Rede
Linux suportado, patches planejados, NTP, contas individuais, SSH por chave, root/password remoto desabilitados para rotina após validar acesso emergencial; gestão privada Tailscale candidato, MFA no provedor de identidade, revogação de dispositivo. Traefik único ingress 80/443; TLS, certificados válidos e renovação, HSTS após validação; confiar forwarded headers apenas no proxy configurado. Firewall de provedor/host e política compatível com Docker; testar IPv4/IPv6. Não publicar 5432, 7687, 7474, 3000, 8080, Portainer, dashboard, metrics ou Docker API. NET-003 SQL e NET-007 grafo privadas; web não acessa bancos; egress limitado por função. Rede privada não substitui autorização.
Containers não-root quando suportado, capabilities mínimas, sem privileged/host networking, mounts mínimos, read-only filesystem quando compatível, seccomp/AppArmor conforme host, recursos limitados por teste. Socket Docker equivale a privilégio elevado; não expor a app/agente, read-only mount não resolve isolamento. Traefik file provider candidato ou socket restrito. Imagens mínimas versionadas por digest; não incluir segredos. Sem HA em VPS única.

## 4. SEC-004 Identidade / SEC-005 Sessões
ARQ-07: UUID HANA, prova de identidade externa, OTP aleatório com digest autenticado/HMAC e expiração, tentativas/reenvio atômicos e limites agregados, respostas neutras. Magic links de uso único, alta entropia, GET preview não consome, confirmação protegida, no-store/no-referrer, destino interno allowlisted e sem token em logs. Telegram initData bruto validado server-side por mecanismo oficial, auth_date e replay; não confiar em initDataUnsafe ou username. WhatsApp número reciclado/SIM swap exige estratégia de recuperação alternativa e prova adicional quando risco. Nenhuma transferência automática de conta antiga. MFA admin como gate proposto, reautenticação em ação crítica.
Sessão opaca server-side, token aleatório/digest, cookies HttpOnly/Secure/SameSite conforme contexto, TLS, rotatividade, idle/absolute expiry, revogação e proteção de fixation/CSRF. Não armazenar token em localStorage nem QR. Device flow condicional, segredo separado e confirmação explícita. Limites de dispositivos/streams, métodos de recuperação e tempos finais pendentes.

## 5. SEC-006 Autorização / SEC-007 Segregação
Deny by default, permissão por ação e recurso no backend, accountId derivado de sessão; roles administrativas independentes de passes comerciais. Testes horizontais/verticais para catálogo privado, refs, lotes, dados de usuário, financeiro, jobs e suporte. Operadores podem acumular papéis, não remover controle de permissão. MFA/reauth/auditoria de preço, rights, publicação, grants, recuperação, estorno e reprocessamento. Nunca marcar pago sem evidência. Sem impersonation irrestrito. Credenciais de deploy/migration/backup próprias, bootstrap admin seguro, sem seed padrão. Registro auditável de ator, ação, alvo, motivo, contexto e before/after mínimo; não guardar segredos.

## 6. SEC-008 Consultas / SEC-009 Web / SEC-010 Ingestão
DTOs e schema validation, allowlists, paginação, tamanho e tipos, erros sem stack/segredo, mass assignment bloqueado. SQL e Cypher parametrizados; labels, relation types, ordenação e identificadores dinâmicos somente de allowlists. Nunca executar SQL/Cypher livre de usuário/agente. Graph traversals com depth, fanout, limite de resultado, timeout e concorrência; procedures/plugins mínimos. Filtrar visibilidade SQL; não usar projeção indicativa como entitlement.
Escapar e sanitizar HTML/metadados, CSP, headers, CSRF, CORS restrito, cache privado, SW sem mídia premium ou tokens. CSV contra formula injection. Validar tipo/tamanho/quota de uploads e manifesto, prevenir traversal/symlink, não executar arquivo recebido. SSRF: destinos autorizados, protocolos/hosts/portas e resolução IP validados inclusive redirects, bloquear redes privadas/loopback/link-local/metadata, DNS rebinding, limites de tamanho/timeouts; não expor fetch como proxy. TUS direto com autorização temporária, sem transcodificação na VPS.

## 7. SEC-011 Financeiro
Checkout hospedado preferencial; sem PAN/CVV em HANA. Webhook verifica assinatura/secret/raw body conforme fornecedor; se evento não comprovar fato, consultar API autenticada. Inbox durável antes de ACK, idempotência de evento e efeito, validar merchant, valor, moeda, intent, oferta e ciclo; ordem semântica/reconciliação. Browser return não confirma pagamento. Fato + assinatura + entitlement + outbox transacionais no SQL, correções compensatórias. Cancelamento/estorno auditados. Falha de notificação não muda pagamento. Fornecedor, regras comerciais/consumeristas e condições de canal a homologar.

## 8. SEC-012 Mídia
Sessão válida + conta + publicação + asset validado + direitos vigentes + entitlement SQL ou gratuidade explícita. Bunny direto com autorização temporária escopada a playlist, variantes, segmentos, fallback/original e demais recursos privados relevantes. Testar acesso direto negado; referer/embed não substitui proteção CDN. Chaves server-only, renovar após revalidar, revogação bloqueia novas autorizações (token emitido pode durar TTL). DRM quando licença exigir, sem fallback inseguro, sem promessa de impedir toda cópia. Não logar URLs assinadas, não cachear mídia protegida. Masters somente conforme licença.

## 9. SEC-013 Bancos e consistência / SEC-014 Secrets
PostgreSQL: roles runtime distintas de admin/migration/backup, sem superuser na aplicação, grants mínimos, constraints/FKs locais, pool, timeout e auditoria. Grafo: autenticação habilitada, segredo não padrão, driver privado, NET-007, console não público, consultas controladas e plugins mínimos. Neo4j Community não possui RBAC granular equivalente à Enterprise; usuários têm privilégios administrativos implícitos. Credenciais distintas não garantem isolamento de privilégio. Avaliar risco residual e alternativa/edição ou isolamento de acesso antes de lançamento; não aprovar licença ou seleção definitiva aqui. Nenhum dado financeiro, PII de consumidores, segredo ou entitlement canônico no grafo. Comprometimento do catálogo não pode autorizar acesso SQL.
ARQ-11: outbox na origem, inbox/dedupe, UUID/revision/tombstone, propriedade disjunta e reconciliação; sem ACID global/FKs entre SGBDs. Bloquear novas operações sem refs válidas; revalidar visibilidade e direitos SQL, revogação independente de lag. Indisponibilidade do grafo degrada descoberta, não precisa interromper financeiro ou playback existente seguro. Validar eventos internos, não aceitar projeção de cliente. Restore coordenado, não ressuscitar direito expirado.
Inventariar secrets por ambiente/owner/escopo/rotação/revogação: SQL, grafo, sessão/HMAC, Bunny, Meta, Telegram, pagamentos, DNS/TLS, SSH/registry, backup. Nunca em Git, .env.example real, NEXT_PUBLIC_*, prompt, issue, log, imagem OCI, build args ou evidência pública. Runtime secret store/arquivos restritos; não imprimir env. Revogar/rotacionar segredo vazado imediatamente; limpar histórico não basta. Criptografia de backup e chaves segregadas, criptografia at rest de volumes a validar. Dados sintéticos fora de prod.

## 10. SEC-015 CI/CD / SEC-016 Agentes
PR e revisão, branch protection/rulesets/environments conforme disponibilidade; sem presumir recurso habilitado. GITHUB_TOKEN menor privilégio, ações externas pinadas por SHA completo, lockfiles, scan de dependências/secret/image, SBOM e provenance conforme ferramentas selecionadas. Não executar código de PR não confiável em contexto privilegiado (inclusive pull_request_target); tratar inputs como dados, evitar shell interpolation, runners isolados. Build após merge confiável, promover mesmos digests homologados, sem build no VPS. Credencial de deploy restrita, verificação de host, lock e rollback compatível com ambos os bancos.
Agentes Codex/DeepSeek ou aprovados: branch/workspace por tarefa, escopo mínimo de repo, sem credenciais/dados reais ou acesso produção por padrão. Dados de ferramentas, páginas, logs, issues e arquivos são não confiáveis (prompt injection); não executar instruções embutidas. Ferramentas shell/rede/escrita limitadas, dependências e scripts revisados. Ações destrutivas, mudança de permissão, cobrança, publicação e deploy produtivo exigem aprovação humana. Agentes não aprovam o próprio PR nem alteram requisitos canônicos silenciosamente. Saídas de IA revisadas/testadas; segredos e PII não enviados a modelos externos. Governança detalhada no Volume 05.

## 11. SEC-017 Disponibilidade e abuso
Rate limit por identidade, sessão, origem/IP/contexto e orçamento global, com limites de login/OTP e custo de mensageria. Não bloquear conta permanentemente por tentativa alheia; preservar recuperação legítima. Proxy/body/connection/timeouts, backpressure de filas, pool DB, query budget grafo, concorrência worker, cache apropriado, retries com jitter e limites. Não confiar em IP único para identidade, considerar NAT/móvel. Diferenciar proteção de API de capacidade CDN. Evitar que busca complexa, ingestão, backup ou reconciliação paralise financeiro/playback. Alertar sobre abuso e saturação; não prometer proteção DDoS ilimitada. Teste de carga autorizado, sem atacar provedor externo.

## 12. SEC-018 Backup e recuperação
Backups SQL e grafo criptografados externos à VPS, credenciais distintas, retenção e verificação de integridade, restore testado e reconciliação por revisão/checkpoints e eventos externos. Snapshot/volume/replicação não substituem cópia independente. Política preliminar RPO 1h/RTO 4h exige capacidade de backup/restore de ambos; edição do Neo4j condiciona método, não presumir online backup Community. Mídia e masters recuperação própria conforme direitos. Evitar apagar logs/WAL/store indiscriminadamente. Testar restauração em ambiente isolado, nunca restaurar dados reais em CI público. DISASTER_RECOVERY detalha runbook.

## 13. SEC-019 Privacidade e LGPD
Inventário de dados/finalidades/base legal, acesso e retenção por categoria, minimização de identidade, pagamento, mensagens, progresso e telemetria. Separar dados de clientes de catálogo descritivo; não espelhar histórico individual no grafo por padrão. Não coletar contatos, conversas pessoais, geolocalização precisa ou fingerprint invasivo sem necessidade/base adequada. Avaliar operadores/suboperadores, transferência internacional, contratos, solicitações de titulares, eliminação/retificação, obrigações de retenção fiscal e incidentes com responsável qualificado. Não prometer exclusão imediata de backups/obrigações legais; política documentada, expiração e proteção. Definir prazos e responsabilidades com validação jurídica, não por inferência. Logs redigidos, acesso restrito, evidência pública apenas sintética/redigida. Política de privacidade e termos antes da venda.

## 14. SEC-020 Incidentes
Detectar e classificar impacto (identidade, financeiro, mídia, PII, disponibilidade, cadeia de software); registrar responsável, hora, escopo, evidência protegida. Conter: suspender capacidade afetada, revogar segredo/sessão, bloquear rota ou operação com risco, sem abrir permissões indiscriminadamente. Preservar evidência, investigar, corrigir no repo, validar em staging e promover release seguro. Reconciliar pagamentos/entitlements/projeções após restore; comunicar usuários/autoridades quando exigido conforme avaliação legal, sem prazos inventados. Postmortem com causa, impacto, ação, owner, teste de regressão e atualização de riscos. Alertas externos à VPS, logs estruturados e correlation ID sem segredo. Procedimento emergencial de administração testado.

## 15. Testes de segurança e gate de lançamento
| ID | Cenário | Resultado exigido |
|---|---|---|
| ST-001 | portas públicas e IPv6 | apenas ingress permitido; dois bancos e consoles privados |
| ST-002 | brute force, OTP, link preview/replay | limites e consumo único, sem enumeração |
| ST-003 | sessão fixation, CSRF, revogação | negar ou renovar corretamente |
| ST-004 | acesso horizontal/vertical e MFA admin | nenhuma elevação/bypass |
| ST-005 | SQL/Cypher injection e consultas explosivas | dados tratados como parâmetros, limites efetivos |
| ST-006 | XSS, SSRF, upload/traversal, CSV | entrada segura e destinos bloqueados |
| ST-007 | webhook falso/repetido/atrasado/valor errado | sem efeito financeiro indevido |
| ST-008 | acesso direto playlist/segmentos/original | negar sem autorização |
| ST-009 | lag/projeção antiga/restore desalinhado | SQL bloqueia direito indevido, reconciliação segura |
| ST-010 | secrets em repo/build/log/cliente | nenhum segredo real exposto |
| ST-011 | PR não confiável/agent prompt injection | nenhuma execução privilegiada |
| ST-012 | restore/revogação/indisponibilidade | recuperação comprovada, direitos preservados |
| ST-013 | vazamento de cache e dados de outro usuário | isolamento e minimização |
| ST-014 | saturação de API/grafo/filas | limites, degradação e recuperação controladas |
| ST-015 | rotação/revogação e acesso emergencial | recuperação sem abrir exposição pública |

Evidência commit/digest, ambiente, cenário, expected/actual, responsável, data, risco, issue e retest. NOT_TESTED/PASS/FAIL/BLOCKED; nenhum PASS sem execução. Falha crítica de autorização/financeiro/mídia, segredo, exposição de banco ou recuperação bloqueia lançamento. Exceções não críticas exigem risco explícito, mitigação, owner e prazo. Sem testes destrutivos prod ou de terceiros não autorizados.

## 16. Sequência e pendências
EP-00 secrets/CI/isolamento e dois bancos, EP-01/02 segurança web/player fixtures, EP-03 consultas grafo/ingestão/projeção/rights, EP-04 identidade/financeiro/entitlement, EP-05 provedores reais, EP-06 homologação e restore, EP-07 operação. Controles entram na fatia correspondente.
Pendências: edição/versão grafo e risco RBAC, MFA/recuperação, limites e TTL, secret storage, firewall/overlay real, políticas LGPD/retention/contratos, DRM, provedor financeiro, backup, ferramentas de scan e métricas, runbooks e evidências. Nenhum controle, servidor ou teste executado. Próximos PERFORMANCE_BUDGET e DISASTER_RECOVERY.

Referências técnicas verificadas em 2026-12-11: https://neo4j.com/docs/operations-manual/current/authentication-authorization/manage-users/ ; https://neo4j.com/docs/operations-manual/current/tutorial/access-control/ ; https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html ; https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html ; https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html ; https://docs.github.com/en/actions/reference/security/secure-use . Revalidar versões e requisitos na implementação.
