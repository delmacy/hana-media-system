# HANA Media System — Deployment Engineering

**ID:** INF-DEP-001
**Versão:** 0.2.2
**Data:** 2026-12-11
**Status:** Fluxo de entrega e desenvolvimento com mocks aprovado; mecanismos detalhados são especificação inicial para revisão e implementação.
**Dependências:** [SYSTEM_ARCHITECTURE](../03-engineering/SYSTEM_ARCHITECTURE.md), [MVP_SCOPE](../01-product/MVP_SCOPE.md).

> **Revisão arquitetural ADR-DATA-001 (2026-12-11):** ADR-DATA-001: incluir PostgreSQL e banco de grafos desde EP-00, ambos com instâncias/volumes/credenciais/fixtures isolados por ambiente. CI testa migrations/constraints e integração real de ambos, espelhamento, falhas entre commits e restauração/reconciliação. Release manifest registra revisões de schemas SQL e grafo; migrations compatíveis e ordenadas, backup externo dos dois e rollback de app somente se ambos compatíveis. Produção recebe sexto container hana-graph, sem porta pública. Nenhum deploy existente foi alterado; procedimentos de backup e migração física detalhados após escolha de edição/versão. ARQ-11 prevalece sobre requisitos de banco único. [ARQ-11 — Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## 1. Objetivo e decisão

Desenvolver no computador local sem exigir serviços externos reais; validar alterações por Pull Request e GitHub Actions; homologar versões em staging antes de promover a produção Hostinger. Integrações de mídia, WhatsApp e Telegram começam simuladas e evoluem isoladamente até o acervo poder ser recebido, validado e publicado. Pagamento e metadados também terão mocks para segurança e repetibilidade. Não confundir teste simulado com homologação real.

## 2. Pipeline de referência

```mermaid
flowchart TD
  DEV[DEV local] --> BR[Branch de trabalho]
  BR --> PR[Pull Request]
  PR --> CI[GitHub Actions: checks]
  CI -->|Falha| BR
  CI -->|Aprovado e revisado| M[Merge main]
  M --> B[Build e registro de imagens por digest]
  B --> S[Deploy staging isolado]
  S --> E[Smoke / E2E / homologação]
  E -->|Falha| BR
  E -->|Aprovação de release| P[Promover mesmos digests para produção]
  P --> H[Health checks e smoke]
  H -->|Falha| R[Rollback compatível ou correção]
```

PR valida o candidato à integração; o merge pode produzir commit distinto, portanto construir e validar a release a partir do commit efetivamente integrado. Build uma vez por release, promover as mesmas imagens de web/api/worker identificadas por digest. Configuração pública dependente de build no Next.js deve ser evitada ou resolvida com configuração de runtime; não pressupor que variáveis NEXT_PUBLIC_* mudem após build. Preferir API relativa de mesma origem. Não reconstruir silenciosamente uma imagem para produção.

## 3. Ambientes

| Componente | DEV | CI | Staging | Production |
|---|---|---|---|---|
| web/api/worker | local Compose / hot reload | containers efêmeros | imagens candidatas | mesmas imagens aprovadas |
| PostgreSQL | volume local | banco descartável | banco isolado, dados sintéticos | persistente |
| Graph database | volume local | instância descartável | grafo isolado, fixtures | persistente |
| Mídia | filesystem + servidor HTTP | fixtures pequenas | mock e biblioteca Bunny de teste | Bunny Stream |
| WhatsApp | mock | mock | mock/número de teste | Cloud API aprovada |
| Telegram | mock | mock | mock/bot separado | bot oficial |
| Financeiro | mock | mock | sandbox do provedor | gateway real |
| TVmaze | fixtures/mock | fixtures | integração controlada | API permitida |
| Segredos | dev sem valor real | temporários, sem prod | exclusivos de teste | exclusivos de prod |

Staging pode começar local ou em host temporário, separado logicamente. Homologação remota e localização definitiva a selecionar. Se staging e prod compartilharem VPS por economia, usar projetos Compose, redes, portas, volumes, credenciais e banco separados, limites de recursos e sem acesso cruzado; isso não cria isolamento físico e pode afetar disponibilidade. Preferir staging temporário/independente quando necessário. Não usar dados reais de clientes em DEV/CI/staging; usar fixtures sintéticas ou dados adequadamente anonimizados e autorizados. Não copiar secrets entre ambientes.

## 4. Estratégia de mocks e contratos

Definir portas de aplicação antes de implementar adaptadores. Contratos compartilhados tipados e DTOs validados; usar respostas realistas, erros e estados, não atalhos de autorização. O adaptador é selecionado pela configuração validada no startup, não por condicionais espalhadas no domínio. Nomes indicativos: MediaProvider, ChannelProvider, PaymentProvider, MetadataProvider; interfaces finais em API_CONTRACTS e documentos específicos.

Separar três níveis:
1. Fixtures de frontend para desenvolver sem backend, usando camada de acesso a dados comum.
2. Backend real com PostgreSQL, grafo e adaptadores externos simulados, exercitando regras reais.
3. Backend integrado a sandbox/teste real e finalmente produção.

Não implementar lógica de negócios paralela nos mocks. Mocks não devem depender de serviços externos. Permitir simulação determinística por cenário, reset/seed reproduzível, inspeção de eventos e falhas; controles de mock disponíveis apenas em ambiente não produtivo, isolados e autenticados quando remotos. Nenhum modo misto em produção capaz de simular pagamento, autorização, identidade ou publicação.

## 5. Media Storage mockado

Uma pasta local, fora do Git, montada no ambiente Docker; exemplo:
```text
.local/
  media/
    source/
    staging/
    published/
      work-demo/
        s01/
          e01/
            video.mp4
            master.m3u8
            segments/
            subtitles.vtt
            poster.jpg
  channel-outbox/
  logs/
tests/fixtures/
  metadata/
  channels/
  payments/
  media-manifest.json
```

Estrutura ilustrativa, não exigir duplicar mídia desnecessariamente. Fixtures pequenas, próprias ou autorizadas; vídeos grandes e .local ignorados no Git. Seeds criam referências fictícias consistentes e dados sintéticos. CI pode gerar ou usar pequena fixture licenciada/produzida para testes, sem baixar acervo real.

A pasta é armazenamento; para o navegador reproduzir, disponibilizar servidor HTTP local (por exemplo Nginx/Caddy ou endpoint dedicado) com Content-Type correto, suporte Range para MP4, HLS para playlists/segmentos, CORS quando necessário. Usar URLs acessíveis ao cliente, não caminhos de disco ou hostname interno Docker. Servir mídia privada via rota/autorização mock equivalente; não expor staging/arquivos brutos. Impedir path traversal e acesso fora da raiz. Tokens simulados e expiração verificáveis em testes. Não executar FFmpeg/transcodificação pesada na VPS; fixtures HLS podem ser geradas localmente quando necessário.

Fluxo: cadastro da ficha → lote → persistência de asset → upload local → processamento simulado por job/evento → validação → publicação integral/progressiva/programada → autorização de reprodução → atualização de progresso. Permitir cenários upload incompleto, mídia ausente, erro de processamento, duplicidade, atraso, expiração, indisponibilidade e retomada. Simulação não prova qualidade de codificação real.

Substituição: adaptador Bunny Stream cria vídeo, emite autorização TUS, recebe/consulta estados, autoriza playlist e segmentos. Testar biblioteca separada, upload retomável, falha de rede, formatos/legendas, ABR, proteção de mídia, eventos duplicados e reconciliação. Não mudar Work/Episode/MediaAsset IDs internos nem regras editoriais por troca de provedor. Assets de teste não são automaticamente assets de produção.

## 6. WhatsApp e Telegram mockados

Um simulador de mensagens e webhooks (interface de desenvolvimento ou fixtures CLI/API) permitirá enviar comandos, receber respostas em outbox e simular erros. Adaptadores compartilham formato normalizado; não falsificar entrega de mensagem real.

- Simular WhatsApp: remetente externo fictício, comandos logar/continuar/assinatura/ajuda/acervo, mensagem recebida, template simulado, entrega/falha.
- Simular Telegram: update/callback/command, chat/user IDs fictícios, comandos equivalentes e contexto Mini App de teste.
- Fluxos de autenticação: desafios e magic links reais no backend de teste, enviados à outbox local; identidade de teste explicitamente restrita ao ambiente. Não implementar bypass de autenticação em produção. Testar desafios expirados, reuso, vínculo conflitante, sessão revogada, repetição de webhook, erro e atraso.
- Verificar assinatura/secreto de webhook com fixtures conhecidas e rejeitar inválidos; integração real valida requisitos específicos de cada plataforma.

Progressão independente: mock → número de teste oficial Meta ou bot de teste Telegram → credenciais reais após homologação e elegibilidade. Produção exige tokens, webhook HTTPS, templates e consentimentos aplicáveis, políticas do canal, limites e procedimentos de recuperação. Não publicar mensagens reais a clientes a partir de staging sem autorização e plano de teste. Telegram initData real deve ser validado no servidor; comportamento de Mini App só homologado em clientes reais. Nenhum resultado mock confirma verificação empresarial ou aprovação comercial.

## 7. Financeiro e metadados simulados

PaymentMock permite criar checkout fictício, evento pendente, confirmação, recusa, renovação, cancelamento, estorno e chargeback; eventos repetidos, atrasados e fora de ordem. A lógica de subscription/entitlement é a mesma usada no real. Testar assinatura, idempotência e conciliação. Nunca usar dinheiro real no CI nem tratar resposta do frontend como confirmação. Sandbox real conforme provedor selecionado; produção deve falhar fechada se não configurada.

MetadataMock retorna fixtures TVmaze licenciadas ou sintéticas, incluindo título alternativo, obra ausente, duplicidade, rate limit, timeout e dados incompletos. Integração administrativa real no Acervo conforme necessidade, respeitando atribuição e licença. Busca federada dos consumidores permanece POST-MVP.

## 8. Estrutura de engenharia proposta

```text
apps/{web,api,worker}/
packages/{contracts,domain,database,integrations,testing,ui,config}/
packages/integrations/
  media/{local,bunny}/
  channels/{mock,whatsapp,telegram}/
  payments/{mock,provider}/
  metadata/{mock,tvmaze}/
infrastructure/
  docker/
  traefik/
  scripts/
  backup/
tests/{unit,integration,contract,e2e,load,fixtures}/
.github/workflows/
  pr-checks.yml
  release-build.yml
  staging-deploy.yml
  production-promote.yml
compose.yaml
compose.dev.yaml
compose.staging.yaml
compose.production.yaml
.env.example
.gitignore
```

Paths e nomes são propostas. Não criar quatro implementações divergentes de Compose; usar base comum e overrides mínimos. Exemplos de configuração: APP_ENV, MEDIA_PROVIDER, WHATSAPP_PROVIDER, TELEGRAM_PROVIDER, PAYMENT_PROVIDER, METADATA_PROVIDER, DATABASE_URL, MEDIA_LOCAL_ROOT. Validação centralizada, secrets injetados; produção rejeita mock, credenciais ausentes e configurações incompatíveis para funcionalidades habilitadas. Integrações opcionais podem ficar explicitamente desabilitadas, nunca implicitamente mockadas. Não criar .env real no Git.

## 9. Engenharia de branches e Pull Request

main como branch integrável/protegida conforme recursos da conta. Branch de trabalho por tarefa (feature/fix/docs), PR pequeno e rastreável. Cada PR: objetivo, requisito/decisão, escopo, alterações, testes, riscos, migrações e evidências. Revisão humana quando necessária e checks obrigatórios; evitar push direto e bypass administrativo. Agentes podem abrir PR, não promover produção autonomamente. Alterações em workflow/infra/secrets requerem revisão explícita. Configurar proteção e permissões conforme plano GitHub; se mecanismo de aprovação nativo indisponível, usar processo explícito de aprovação e credenciais de deploy restritas, documentando limitação.

## 10. CI — validação de PR

**Regra aprovada em 2026-12-11:** testes automatizados e prevenção de regressões são obrigatórios desde EP-00. Cada fatia funcional inclui testes novos e regressão dos consumidores afetados; cada correção de bug inclui reprodução automatizada quando viável. Configurar checks obrigatórios de GitHub Actions e proteção da main, verificando que falhas, cancelamentos e skips indevidos impeçam merge/promoção. Não aceitar testes vazios, desabilitar assertivas ou usar mocks como bypass. A suíte cresce com as funcionalidades implementadas, com PostgreSQL e grafo reais descartáveis e mocks externos. Ver [QA-001 — Testing Strategy](../05-planning/TESTING_STRATEGY.md).

Etapas propostas, paralelizar quando útil:
- checkout com permissões mínimas, instalação por lockfile, lint, formatação, typecheck.
- testes unitários de regras e funções críticas.
- PostgreSQL e grafo efêmeros: migrações/constraints desde bancos vazios e cenário de atualização; testes de integração, referências, consistência e invariantes.
- testes de contrato dos adaptadores mockados, com eventos e erros.
- E2E de jornadas críticas com fixtures: catálogo, login, pagamento simulado, entitlement, ingestão e publicação, reprodução, progresso, cancelamento/revogação.
- build de web/api/worker e validação de configuração Compose.
- verificação de dependências, imagem e segredos (política de severidade a definir); relatório de falhas e artefatos não sensíveis.

PR de fork/código não confiável não recebe secrets de produção nem executa deploy privilegiado. Não usar pull_request_target com checkout/execução de código não confiável e segredos. Runner de CI não é a VPS de produção. Pin de dependências/actions e permissões mínimas. Testes obrigatórios sem rede de provedores reais; smoke externo separado, autorizado e controlado.

## 11. Build e promoção de release

Após merge e checks, workflow confiável constrói imagens de web/api/worker, registra em registry (GHCR proposto), tags de commit/release e digest imutável. Registrar manifesto de release com commit, digests, revisões dos modelos SQL/grafo, resultado de testes e versão/configuração esperada. Não usar latest como identidade da implantação. Não embutir segredos em imagens, layers ou logs. Staging recebe manifesto e configuração própria.

O comando `npm run release:manifest` gera um manifesto verificável com SHA do commit, versão do pacote, ambiente, estado dos testes e hashes SHA-256 de lockfile, Compose, migrações e workflows. O workflow de validação estendida publica esse manifesto somente após os testes sintéticos passarem; ele não contém segredos nem autoriza promoção.

## 12. Homologação em staging

Aplicar migrações revisadas, verificar readiness/health, smoke e E2E com ambiente isolado. Avaliar compatibilidade dos canais, navegador/dispositivo, integração real de mídia e pagamentos, latência, logs e consumo. Registrar evidências e limitações. No início, staging mockado valida apenas software e contratos; antes de promover release comercial, homologar integrações reais necessárias e garantir que nenhuma rota mock esteja acessível na produção.

Critérios mínimos: build reproduzível, testes obrigatórios verdes, migrações verificadas, autorização/financeiro sem bypass, direitos e publicação válidos, reprodução e progresso funcionais, rollback planejado, erros críticos tratados, aprovação explícita do responsável. Carga, RPO/RTO e métricas quantitativas conforme documentos específicos; não alegar SLA sem teste.

## 13. Deploy de produção

Disparo de promoção manual/aprovada para manifesto já homologado, por workflow confiável. Credenciais e environment restritos, host conhecido/SSH key dedicada ou mecanismo seguro equivalente, host key verificada. Deploy com exclusão mútua por ambiente; não executar dois deploys simultâneos. Pré-checagem de disco/memória/configuração, backup verificável dos dois bancos conforme risco da migração, pull por digest, migrator único, atualização Compose, health checks e smoke pós-deploy. Registrar versão anterior, nova versão, operador, data e resultado. Aplicar políticas de proteção de branches e environments quando disponíveis. Não usar imagens ou volumes de staging como dados de produção.

## 14. Migrações, rollback e recuperação

Migrações versionadas e testadas em staging. Preferir expand/contract: adicionar estruturas compatíveis, migrar dados, alterar consumidores e remover antigas somente em release posterior. Evitar operações destrutivas automáticas. Backup externo e teste de restauração; plano de migração com impacto, reversibilidade e tempo esperado.

Rollback de app repõe digests anteriores apenas se os dois modelos e dados forem compatíveis. Não executar down migration destrutiva automaticamente. Se incompatível, correção progressiva ou recuperação controlada com análise de perda de dados; reconciliar eventos financeiros e mídia externos após restauração. Preservar logs sem segredos. Janela de manutenção quando necessária; Compose em VPS única não garante zero downtime.

## 15. Evolução do desenvolvimento por entregas

| Etapa | Entrega | Evidência de avanço |
|---|---|---|
| E0 | Repositório, contratos, Compose dev, seeds, CI básico | setup local reproduzível, workflows executáveis e gates verificados em PR positivo e negativo |
| E1 | Frontend com fixtures e mock API | navegação, catálogo, Work Hub, player local |
| E2 | Backend de acervo + grafo + refs PostgreSQL + pasta de mídia | ficha, lote, estados, publicação, reprodução autorizada |
| E3 | Identidade, comercial/financeiro, canais e pagamento simulados | jornada completa, entitlement, comandos e testes de falha |
| E4 | Bunny Stream real em teste | upload direto, transcodificação, proteção e reprodução verificadas |
| E5 | WhatsApp/Telegram reais de teste e pagamento sandbox | webhooks, login, conciliação e política de canais homologados |
| E6 | Staging integrado e piloto | E2E, segurança, backups, carga, aprovação |
| E7 | Produção Hostinger + Bunny | release por digest, smoke, operação e publicação autorizada |

E4/E5 podem ocorrer em paralelo ou antes se forem dependências necessárias; não exige waterfall rígido. Desenvolvimento de funções futuras permanece fora do MVP. Primeiro criar e testar a cadeia editorial e audiovisual com mocks; somente depois liberar conteúdo autorizado real e assinaturas em produção. Dashboard e busca avançada após MVP.

## 16. Critérios de aceite de engenharia

- Novo desenvolvedor inicia ambiente com instruções versionadas, sem contas de terceiros.
- Fixtures e mocks exercitam estados positivos e negativos com resultados repetíveis.
- Alteração de provedor ocorre por adaptador/configuração e contratos, sem modificar regras de acervo, identidade e assinatura.
- Toda mudança funcional percorre PR, CI e homologação; produção recebe versão identificável já homologada.
- Dados e segredos são segregados; produção rejeita mocks de capacidades habilitadas.
- Upload/publicação e pagamentos são reconciliáveis e não duplicam efeitos.
- Rollback e restauração são testados; falhas geram logs e procedimento de resposta.
- Integrações reais obrigatórias têm evidência de homologação e aprovação antes do lançamento.

## 17. Pendências e governança

A decisão de fluxo DEV → PR → Actions → staging → production e mocks iniciais de pasta de mídia/WhatsApp/Telegram foi aprovada em 2026-12-11. Mocks de pagamento/metadados, registry GHCR, estratégia de branches, nomenclatura, teste e controles de promoção são propostas de engenharia derivadas. Escolher runner/registry definitivos, local de staging, domínio, versão de stack, método de deploy, provedor financeiro, credenciais e políticas de release. Documentação não constitui workflows executáveis, servidores provisionados ou testes realizados. Implementação seguirá PRs próprios.
