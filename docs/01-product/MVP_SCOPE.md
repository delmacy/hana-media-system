# HANA Media System — MVP Scope

**Versão:** 0.2.1
**Identificador:** PROD-002
**Data:** 2026-12-11
**Status:** Escopo de lançamento aprovado; requisitos detalhados e decisões técnicas pendentes conforme indicação.
**Dependências:** [PRODUCT_VISION.md](PRODUCT_VISION.md), [BUSINESS_MODEL.md](BUSINESS_MODEL.md).

## 1. Objetivo e princípio de trabalho

Entregar um produto comercialmente utilizável, capaz de apresentar, distribuir e monetizar conteúdo audiovisual autorizado, com operação administrativa mínima sustentável.

O MVP está limitado a três núcleos: Frontend, Acervo, Comercial e Financeiro. Os serviços centrais, o Backoffice e a infraestrutura são meios de sustentação desses núcleos, não frentes autônomas de expansão de escopo.

A diretriz aprovada em 2026-12-11 substitui a proposta anterior de construir simultaneamente todos os módulos administrativos, dashboards e inteligência de demanda. Preservar as decisões anteriores como planejamento, sem convertê-las em requisitos de lançamento.

Classificação:
- MVP: necessário ao lançamento comercial.
- FOUNDATION: base necessária ao MVP ou à evolução sem retrabalho desproporcional; não autoriza implementar módulos futuros completos.
- POST-MVP: evolução planejada após lançamento.
- EXPERIMENTAL: hipótese a validar.
- FUTURE: possibilidade de longo prazo.

As listas abaixo delimitam capacidades, não a quantidade de aplicações, tabelas ou microsserviços.

## 2. Configuração comercial e conteúdo inicial

- Um único universo ativo: Doramas, começando por doramas tradicionais.
- Single Pass: R$ 9,90/mês, única modalidade inicialmente contratável.
- Duo (R$ 17,90), Triple (R$ 21,90) e Full (R$ 24,99): definidos no catálogo comercial, desativados para novas vendas no lançamento.
- Conta centralizada e conteúdo público de descoberta; reprodução premium condicionada a direito de acesso válido.
- Minidoramas poderão ser adicionados posteriormente ao universo Doramas e eventualmente separados em universo próprio, conforme volume, demanda, viabilidade e política de transição para assinantes existentes.
- Separar universo, tipo de obra e formato audiovisual; evitar duplicação de obras, mídia e histórico quando houver reorganização.
- Referência preliminar anterior: 30 obras e 500 episódios. Não é meta aprovada nem requisito mínimo de lançamento. Dimensionamento depende de direitos, disponibilidade, custo e qualidade.

## 3. Núcleo 01 — Frontend (FO)

### FO-01 — Application Shell e Design System (MVP)
Identidade visual, componentes reutilizáveis, navegação responsiva, temas, controles convencionais e preservação do contexto de navegação. Estrutura para múltiplos universos (FOUNDATION), com somente o universo publicado apresentado ao consumidor inicialmente. Não construir toda a experiência multiuniverso como condição de lançamento.

### FO-02 — Home e catálogo (MVP)
Palco dinâmico, prateleiras editoriais, obras disponíveis, novidades, populares, continuar assistindo, categorias, gêneros, filtros por país e visualizações em carrossel, grade e lista. Estados vazio, carregamento e indisponibilidade. Configuração editorial no núcleo Acervo.

### FO-03 — Progressive Content Expansion (MVP)
Thumbnail, expansão contextual, sinopse e informações resumidas, prévia autorizada quando disponível, acesso ao Work Hub, uma única expansão simultânea, reversibilidade e preservação do contexto de origem. Comportamento final de promoção ao palco versus expansão localizada permanece EXPERIMENTAL e deverá ser decidido em INTERACTION_SPEC.md.

### FO-04 — HANA Scroll Parallax (MVP)
Paralaxe horizontal e vertical das imagens, baseada na posição no viewport, sem requisição adicional durante movimento; texto independente e fixo, otimização de elementos visíveis e preferência de movimento reduzido. Parâmetros e testes de desempenho nos documentos específicos.

### FO-05 — Work Hub (MVP)
Ficha editorial independente da mídia: títulos, capa autorizada, sinopse, comentário editorial, país, idioma, ano, gêneros, classificação indicativa quando disponível, estado da produção e disponibilidade no HANA, elenco básico, temporadas e episódios, progresso, biblioteca e ação de reprodução ou contratação. Links oficiais de OST e relacionamentos básicos quando disponíveis. Não inventar dados ou comentários de usuários. Recursos de comunidade, notícias avançadas e perfis aprofundados de artistas ficam para evolução.

### FO-06 — Universal Player (MVP)
Reprodução autorizada, qualidade adaptativa, controles personalizados essenciais, play/pause, seek, avanço/retrocesso, legendas, seleção de áudio e qualidade quando suportadas, velocidade quando suportada, tela cheia ou alternativa, seleção de episódios, continuidade configurável, sincronização de progresso, bloqueio de controles e tratamento de falhas. Experiência compartilhada entre ambientes homologados, com adaptadores e degradação controlada. Provedor, resoluções, limites e gestos finais a validar.

### FO-07 — Feed de descoberta
A descoberta pública é parte da visão do produto. Feed imersivo avançado, interações contextuais e recomendação personalizada não são bloqueadores do lançamento. A extensão mínima de um feed editorial dentro do Frontend será decidida na especificação das telas; aproveitar o catálogo e conteúdo promocional autorizado, sem criar motor de recomendação independente. (Escopo detalhado pendente.)

### FO-08 — Busca local (MVP)
Pesquisar títulos e títulos alternativos, filtrar e abrir fichas locais; tratamento de nenhum resultado. Registrar eventos essenciais de pesquisa conforme seção 6. Busca externa, cadastro automático por pesquisa, interesses explícitos em títulos indisponíveis e busca semântica: POST-MVP.

### FO-09 — My HANA (MVP)
Obras salvas, histórico, continuar assistindo, progresso e obras concluídas; sincronização e remoção conforme regras de dados. Coleções avançadas, gamificação e estatísticas pessoais: POST-MVP.

### FO-10 — Identidade e autenticação (MVP)
Conta centralizada, autenticação sem senha e identificação por celular, verificação de identidade, sessões persistentes e revogáveis, logout, recuperação, proteção contra abuso. Número de celular não é identificador primário imutável da conta. Canais e regras de recuperação dependem de homologação e BUSINESS_RULES.md.

### FO-11 — Contratação (MVP)
Oferta vigente, preço, periodicidade e condições claras; checkout, confirmação confiável de pagamento, ativação de acesso, situação de assinatura, cancelamento e reativação conforme regras aplicáveis. Somente oferta publicada e elegível.

### FO-12 — Conta (MVP)
Identidade, situação de assinatura, sessões/dispositivos, preferências essenciais, suporte e privacidade. Limites e políticas ainda pendentes.

### FO-13 — Radar (POST-MVP quanto à inteligência de novidades)
Comunicação operacional de autenticação e assinatura é essencial quando necessária. Radar editorial, acompanhamento de lançamentos e notificações de obras desejadas evoluem posteriormente, preservando a decisão de notificar interessados quando o conteúdo se tornar disponível.

## 4. Núcleo 02 — Acervo

### BO-02 — Gestão de universos (MVP/FOUNDATION)
Cadastrar e configurar universo, associação de obras, tema e disponibilidade; apenas Doramas ativo no lançamento. Preparar expansão por configuração quando o formato de conteúdo for compatível. Não implementar leitores futuros.

### BO-03 — Gestão de acervo e fichas (MVP)
Cadastrar, editar, revisar, publicar e despublicar obras, temporadas, episódios, classificações, elenco e metadados. Ficha editorial existe sem mídia, com sinopse e comentário editorial; manter procedência, licenças e direitos. Separar estados editorial, produção original, disponibilidade audiovisual, licenciamento e progresso individual.

Identidade de catálogo: obra, temporada e episódio possuem UUIDs estáveis próprios; temporadas pertencem a obras e episódios a temporadas. Código de registro autoral é opcional e independente do UUID. Arquivos de mídia são registros separados, identificados por UUID e vinculados à obra ou ao episódio correspondente. A administração do acervo reutiliza a navegação e as fichas do cliente, acrescentando controles para editar dados, carregar mídias, selecionar miniaturas, ocultar, suspender ou remover conteúdo.

TVmaze é fonte principal aprovada para metadados. Importação administrativa pode integrar o acervo inicial de forma simples; busca federada e cadastro automático acionado pela busca do consumidor ficam POST-MVP. Preservar referências externas, identificadores estáveis, deduplicação, fonte, data, licença e atribuição. Validar cobertura para doramas e direitos de imagens e dados derivados. Tradução automática posterior em português, armazenada por versão, sem IA a cada consulta; no MVP admitir edição editorial manual e textos de origem autorizados.

### BO-04 — Central universal de ingestão e mídia (MVP/FOUNDATION)
Upload em lote prioritário, upload individual para correções, associação de arquivos às obras e episódios, acompanhamento de processamento e falhas, reprocessamento, integridade e disponibilidade. Pipeline compartilhado e assíncrono com identificação, processamento, validação técnica e de direitos, publicação. Fila persistente, recuperação de falhas e proteção contra duplicidades; retomada de upload e controle de concorrência conforme capacidade do provedor.

Preservar os mecanismos planejados de importação por URL autorizada, API, manifesto JSON/CSV, pasta monitorada e transferência entre servidores. Implementar adaptadores adicionais somente quando necessários à operação inicial; nenhum conector específico não validado é bloqueador do MVP. Segurança de origens remotas, tamanho, acesso à rede interna, credenciais e arquivos temporários. Não pressupor armazenamento de toda a mídia no servidor da aplicação.

Pipeline editorial independente do audiovisual. Vincular mídias a fichas já existentes e não duplicar obra/histórico.

### BO-05 — Curadoria e publicação (MVP)
Administrar ordem de prateleiras, destaques, palco e disponibilidade; publicar e suspender conteúdo sem novo deploy do frontend. Três modalidades aprovadas: integral, progressiva por episódio e programada por calendário. Só liberar mídia autorizada e validada tecnicamente. Retirada por expiração ou suspensão de direitos; manter ficha editorial se sua licença permitir. "Em breve" apenas com disponibilização confirmada, não como promessa automática para obras indisponíveis.

### Gestão mínima de mídia
Um contrato de integração extensível é FOUNDATION; o número de provedores operacionais e o provedor inicial não foram confirmados. Bunny Stream é candidato. Não desenvolver múltiplas integrações sem necessidade. Monitoramento técnico essencial de falhas de processamento/reprodução integra a operação, não depende de dashboard analítico.

## 5. Núcleo 03 — Comercial e Financeiro

### BO-06 — Central de Gestão Comercial (MVP)
HANA Commercial Manager, administradores autorizados, catálogo versionado de ofertas, configuração de nomes, valores, quantidade de universos, elegibilidade e disponibilidade; consultar quatro grupos de passes; publicar versões sem modificar código ou frontend; registrar alterações administrativas. Preservar condições contratuais existentes conforme aplicável. Sincronizar com provedor antes de disponibilizar oferta inconsistente; não autorizar acesso indevido nem alterar silenciosamente contratos. Somente Single Pass contratável inicialmente.

### BO-07 — Gestão de assinaturas (MVP)
Consultar assinaturas, modalidade, versão comercial, vigência, estado financeiro, pagamentos e histórico. Operações administrativas autorizadas e justificadas. Renovação, cancelamento, reativação, suspensão e estorno conforme regras comerciais e eventos verificados. Conciliação básica; não modificar arbitrariamente pagamentos confirmados.

### Financeiro operacional (MVP)
Tabelas e filtros para pagamentos recebidos/pendentes/recusados, vencimentos, taxas do provedor quando disponíveis, estornos, receitas registradas, situação de assinaturas e inconsistências de conciliação. Distinguir receita, caixa e lucro. Não é ERP contábil, nem dashboard de inteligência financeira.

### BO-08 — Administração essencial de usuários (MVP)
Consulta de contas, estado, identidades verificadas, sessões, direitos de acesso, suporte, operações de privacidade e intervenções autorizadas. Acesso restrito a dados pessoais. Permissões administrativas mínimas por responsabilidade e auditoria; matriz sofisticada de papéis não é bloqueador.

### Serviços de pagamento e acesso (MVP)
Separar plano, oferta versionada, assinatura, entitlement e evento financeiro. Backend é autoridade sobre acesso efetivo. Webhooks autenticados, idempotência, conciliação, tratamento de falhas e reprocessamento; não liberar premium por mera resposta do frontend. Provedor a definir (Hotmart candidata); respeitar políticas de pagamento dos canais e condições legais. Prorrata, tolerância, dispositivos, simultaneidade, recuperação e transição contratual ainda pendentes.

## 6. Serviços centrais e infraestrutura — capacidade mínima compartilhada

Implementar apenas responsabilidades necessárias aos três núcleos; monólito modular é referência, não obrigação de microsserviços.

Inventário lógico de referência (IDs preservados da proposta anterior; não são unidades de implantação):
- CS-01 Identity; CS-02 Authorization; CS-03 Universe; CS-04 Catalog; CS-05 Media; CS-06 Commercial; CS-07 Subscription; CS-08 Entitlement; CS-09 Payment Integration; CS-10 Playback; CS-11 Watch Progress; CS-12 Library; CS-13 Discovery (curadoria mínima); CS-14 Search (local); CS-15 Notification (essencial operacional); CS-16 Integration (adaptadores necessários); CS-17 Audit; CS-18 Telemetry (mínima).
- CS-19 Metadata Federation, CS-20 Translation, CS-21 Demand Intelligence: evolução planejada, exceto importação administrativa básica de metadados necessária ao acervo.

Infraestrutura de referência:
- INF-01 execução e ambientes; INF-02 persistência e migrações; INF-03 streaming/CDN; INF-04 armazenamento; INF-05 processamento assíncrono; INF-06 segurança; INF-07 logs/métricas/alertas essenciais; INF-08 backup e restauração validada; INF-09 testes, deploy e rollback.

Registrar desde o MVP dados operacionais necessários à assinatura, pagamentos e progresso. Como fundação de analytics, registrar eventos essenciais de buscas submetidas, ausência de resultado, visualizações de obra, início, duração e conclusão de reprodução, contratação, renovação, cancelamento e falhas de pagamento, conforme necessidade, privacidade, minimização e retenção. Não coletar cada tecla, dados pessoais desnecessários nem duplicar eventos financeiros. Não construir data warehouse ou plataforma avançada de analytics. Esquemas, finalidade e retenção a definir em documentos de dados e segurança.

## 7. Canais e estratégia técnica

Site responsivo como referência. Telegram Mini App, WhatsApp via links e autenticação compatível, PWA: canais previstos, homologação e prioridade exatas pendentes. Respeitar políticas de plataformas e validar reprodução, gestos, autenticação e pagamentos. Smart TV / Media Station X mediante homologação, sem bloquear o site por incompatibilidade específica; aplicativos nativos fora do escopo imediato.

Referência tecnológica a detalhar nos documentos de engenharia: Next.js, React, TypeScript, Tailwind/shadcn, NestJS modular, PostgreSQL transacional e grafo canônico do catálogo (ADR-DATA-001/ARQ-11; Neo4j candidato), HTML5 Video/HLS, Docker/Traefik e Bunny Stream como candidato. Não assumir integração ou desempenho já testados.

## 8. Evolução planejada — explicitamente fora do lançamento

### Fase 02 — Dashboard / Business Intelligence (POST-MVP)
BO-01 Dashboard; BO-09 visão analítica de monitoramento e auditoria (registros essenciais já existem no MVP). Gráficos de faturamento, coortes, churn, CAC/LTV, margem por assinante, consumo, custos de mídia e FinOps; previsões e simulações. Métricas baseadas em dados reais e definições verificáveis.

### Fase 03 — Search & Demand Intelligence (POST-MVP)
BO-10 Central de demanda, BO-11 gestão avançada de metadados/traduções. Busca local primeiro, TVmaze como fonte principal de busca externa quando necessário. A simples busca que encontra obra relevante inexistente no catálogo deverá cadastrá-la automaticamente como indisponível (não "em breve" sem confirmação). Identificador permanente, deduplicação por fonte/ID, relevância, normalização, cache e limites do fornecedor. Ficha editorial pode existir antes da mídia. Enriquecimento e tradução persistente para português em etapa posterior; preservar original, atribuição e licença.

Botão "Quero essa obra" na ficha e no acervo, registro explícito de interesse, lista de desejadas e aviso/Radar quando a reprodução for disponibilizada. Contar pesquisas submetidas, inclusive sem resultado; distinguir consultas genéricas, homônimos, títulos alternativos, pesquisas repetidas, usuários únicos, visitantes e assinantes quando identificáveis legitimamente; não atribuir demanda indistintamente a todos os resultados. Prevenir abuso e observar privacidade. Relatório de demanda por período e obra, com exportação estruturada agregada JSON/CSV.

### Fase 04 — Acquisition Intelligence (POST-MVP)
Decisão de aquisição considera demanda interna e qualidade percebida em avaliações públicas. Não confundir popularidade com qualidade; obras com menos interessados e melhor reputação podem ter prioridade superior. Análise inicialmente manual assistida por IA externa com pesquisa ampla na internet, usando relatório agregado, sem exportar identidade dos clientes. Buscar fontes públicas permitidas, registrar referências, notas, escala, quantidade de votos quando disponível, data, divergências e incerteza. Não inventar avaliações. Não exigir API de ratings nem algoritmo fixo de pesos 70/30. Agente integrado, orquestração periódica e modelo adaptativo somente se justificados. Decisão final humana considerando direitos, custos, qualidade, diversidade e potencial de consumo; medir consumo após publicação.

### Fase 05 — Expansão de universos (POST-MVP)
Minidoramas poderão entrar primeiro no universo Doramas. Novos universos, leitores especializados e ativação de demais passes conforme disponibilidade, direitos e demanda. Segregação comercial condicionada à transição dos contratos. A sequência de expansão não estabelece calendário obrigatório.

### Outras evoluções (FUTURE/EXPERIMENTAL)
Publicidade avançada, comércio contextual, afiliados, marketplace, cultura/turismo, comunidade, comentários sincronizados, watch parties, IA contextual, gamificação, recomendação avançada, app nativo, infraestrutura distribuída complexa. Não bloquear MVP por essas capacidades.

## 9. Ordem de implementação de referência

1. Frontend evolutivo: Design System, navegação, catálogo, Work Hub, player e jornadas com mocks e contratos de dados.
2. Acervo: persistência, gestão administrativa, ingestão e publicação, integração de mídia autorizada.
3. Comercial e financeiro: identidade, ofertas, assinatura, integração financeira, autorização e conciliação.
4. Integração ponta a ponta, segurança, restauração de backup, homologação e piloto comercial.
5. Após o MVP: dashboard, depois busca avançada e demanda, depois análise de aquisição por IA; expansão conforme maturidade.

Identidade, contratos de dados e infraestrutura podem ser construídos antes de uma etapa quando forem dependências reais; ordem de trabalho não exige waterfall rígido. Frontend com mocks não pode ser confundido com produto comercial completo.

## 10. Critérios gerais de conclusão

Frontend: usuário consegue navegar, localizar obra, autenticar, contratar oferta elegível, reproduzir conteúdo autorizado, salvar/retomar progresso e administrar conta/assinatura.

Acervo: operador cadastra ficha independentemente de mídia, carrega episódios em lote, associa, valida e publica conteúdo autorizado; organiza catálogo, corrige falhas, despublica quando necessário e verifica direitos.

Comercial/financeiro: administrador configura ofertas e preços, consulta pagamentos e vigências, reconcilia eventos; sistema confirma pagamentos de forma confiável, concede e revoga direitos corretamente, trata duplicidade e falhas, preserva condições comerciais e permite cancelamento.

Base operacional: segurança, privacidade, acessibilidade, estados de erro, logs, backups restauráveis, testes ponta a ponta, custos mínimos monitoráveis, ambientes homologados e procedimentos de suporte. A conclusão visual isolada não é lançamento. Dashboards, busca federada e IA de aquisição não são critérios de conclusão.

## 11. Registro das decisões de revisão

- MVP-DEC-001: Doramas inicialmente; minidoramas posteriormente, possivelmente no mesmo universo antes de eventual separação.
- MVP-DEC-002: ingestão universal com upload em lote prioritário; outros mecanismos preservados, implementação por necessidade.
- MVP-DEC-003: ficha editorial independente das mídias, sinopse e comentário editorial.
- MVP-DEC-004: publicação integral, progressiva e programada.
- MVP-DEC-005: registro de demanda por pesquisa e interesse explícito; cadastro automático de resultados externos relevantes — POST-MVP.
- MVP-DEC-006: TVmaze fonte principal de metadados; busca federada POST-MVP, importação administrativa básica pode atender ao acervo inicial.
- MVP-DEC-007: tradução persistente posterior para português — POST-MVP.
- MVP-DEC-008: priorização por demanda e qualidade, IA com pesquisa ampla posterior, sem API de ratings obrigatória — POST-MVP.
- MVP-DEC-009: lançamento limitado aos três núcleos; dashboard depois, pesquisa avançada em seguida; manter evolução documentada. Aprovada em 2026-12-11.

## 12. Pendências de especificação

Não se consideram aprovadas automaticamente as propostas anteriores de resoluções, limite de cinco dispositivos/uma reprodução, carência, e-mail de recuperação, conteúdo integral gratuito, provedor de mídia/pagamento, papéis administrativos detalhados, onboarding, modalidades de automação, canais exatos, feed mínimo, PCE final, metas de desempenho e volume de acervo. Resolver nos respectivos documentos antes de implementar ou homologar as capacidades afetadas.

A seleção definitiva dos fornecedores e a validação dos direitos, da economia unitária e do custo de streaming são condições de viabilidade comercial. Nenhum custo, catálogo ou desempenho hipotético constitui evidência real.

## 13. Governança de escopo

O repositório é a referência documental. Cada requisito e atividade deverá declarar sua classificação e vinculação a um núcleo/fase. Não promover item POST-MVP, EXPERIMENTAL ou FUTURE para MVP sem decisão explícita e revisão de escopo. Preservar IDs existentes para rastreabilidade, mesmo quando a função migra de fase.

O PRODUCT_ROADMAP.md deverá manter os itens adiados visíveis, sem transformá-los em obrigações da primeira entrega.
