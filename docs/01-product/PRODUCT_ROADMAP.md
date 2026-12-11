# HANA Media System — Product Roadmap

**Versão:** 0.2.0
**Identificador:** PROD-003
**Data:** 2026-12-11
**Status:** Diretriz de especialização aprovada; planejamento de evolução registrado, metas e decisões específicas pendentes.
**Dependências:** [PRODUCT_VISION.md](PRODUCT_VISION.md), [BUSINESS_MODEL.md](BUSINESS_MODEL.md), [MVP_SCOPE.md](MVP_SCOPE.md).

> **Revisão arquitetural ADR-DATA-001 (2026-12-11):** ADR-DATA-001: orientação a grafos torna-se fundação do catálogo no MVP (grafo canônico + PostgreSQL transacional, integração e espelhamento seletivo). EP-00/fundação inclui ambos os SGBDs, e entrega de acervo inclui obras, episódios, créditos, organizações e conexões essenciais. Não acrescentar GraphRAG, recomendações complexas, turismo, algoritmo de ciência de grafos ou busca federada ao lançamento. Graph Discovery avançado e exploração cultural são evolução nas fases já previstas; sem datas ou metas adicionais impostas. ARQ-11 define a persistência e o critério de escala. [ARQ-11 — Knowledge Graph Architecture](../03-engineering/KNOWLEDGE_GRAPH_ARCHITECTURE.md).

## 1. Objetivo

Organizar a evolução incremental do HANA, preservando sua visão de longo prazo sem ampliar indevidamente o escopo de implementação de cada entrega. Estabelecer prioridades, dependências, marcos de maturidade e possibilidades de expansão. Não constitui cronograma com datas fixas.

## 2. Princípios de evolução

Desenvolvimento incremental; validação funcional antes da expansão; sustentabilidade econômica; modularidade arquitetural; independência de fornecedores quando tecnicamente justificável; automação progressiva; expansão orientada por demanda; qualidade e diversidade do acervo; respeito aos direitos de distribuição e utilização; priorização de processos determinísticos; IA quando representar benefício operacional; controle rigoroso de escopo.

Funcionalidades futuras documentadas não constituem autorização de implementação imediata.

### 2.1 Especialização antes da diversificação — decisão aprovada (ROAD-DEC-001)

Priorizar a profundidade e a relevância do universo Doramas antes da abertura de outros universos. Começar por doramas tradicionais, ampliar a variedade de gêneros, países, obras clássicas e lançamentos autorizados, e considerar a incorporação adjacente de minidoramas ao mesmo universo.

Não expandir horizontalmente apenas porque a arquitetura permite fazê-lo. A expansão deverá ser consequência da maturidade do acervo, da audiência, da operação e da sustentabilidade econômica. Nenhum novo universo premium deverá ser lançado sem proposta de valor e conteúdo suficientes para justificar sua assinatura individual. Não há quantidade mínima universal de obras aprovada.

Avaliar demanda demonstrável, qualidade e diversidade de conteúdo, direitos, viabilidade financeira, retenção, capacidade de manutenção, adequação técnica ao formato e impacto sobre os assinantes atuais. Os indicadores e limiares quantitativos serão definidos com evidências reais. A eventual separação comercial de minidoramas deverá preservar os direitos contratuais aplicáveis e prever transição adequada.

## 3. Eixos de crescimento

- Horizontal: universos, formatos, canais, idiomas, mercados e públicos.
- Vertical: experiência, funcionalidades, automação, desempenho, administração e inteligência.
- Empresarial: novas fontes de receita, parcerias, produtos, serviços, marcas e atividades complementares.

A evolução vertical do universo existente terá prioridade sobre a diversificação prematura. Atividades paralelas são possíveis quando justificadas, sem alterar o escopo aprovado.

## 4. Classificação de funcionalidades

- MVP: obrigatório para lançamento.
- FOUNDATION: fundação arquitetural necessária.
- POST-MVP: evolução planejada.
- EXPERIMENTAL: hipótese sujeita à validação.
- FUTURE: possibilidade estratégica de longo prazo.

A classificação de MVP_SCOPE.md prevalece quanto ao escopo de lançamento. Não interpretar uma fundação extensível como autorização para construir módulos futuros completos.

## 5. Fase 00 — Fundação

### Objetivo
Preparar documentação, arquitetura, governança e ambiente necessários ao desenvolvimento.

### Entregas
Documentação estratégica, requisitos funcionais e não funcionais, Design System, arquitetura lógica e tecnológica, modelo de dados, contratos de integração, estratégia de testes, ambiente de desenvolvimento e governança de agentes.

### Critério de conclusão
Especificações suficientes para iniciar a implementação sem contradições estruturais relevantes. Não exigir detalhamento completo de todas as funcionalidades futuras antes de começar o MVP.

## 6. Fase 01 — MVP comercial

O escopo desta fase é definido pelo MVP_SCOPE.md.

### 6.1 Frontend
Interfaces, componentes, navegação, catálogo, Work Hub, player, busca local, biblioteca, autenticação e contratação. Priorizar interfaces reutilizáveis e contratos de dados, evoluindo de dados simulados para integrações reais.

### 6.2 Acervo
Gestão de universos, obras, fichas editoriais independentes de mídia, temporadas, episódios, metadados, ingestão em lote, processamento audiovisual e publicação. Universo inicial Doramas, começando por doramas tradicionais. Importação administrativa básica de metadados pode atender ao acervo inicial; busca federada dos consumidores é posterior.

### 6.3 Comercial e financeiro
Configuração de ofertas, preços, identidade, assinaturas, pagamentos, direitos de acesso, renovação, cancelamento e conciliação financeira básica. Somente Single Pass a R$ 9,90/mês inicialmente contratável; demais passes definidos, mas desativados.

### 6.4 Integração e homologação
Integração ponta a ponta, segurança, testes de reprodução, homologação de canais selecionados, validação de pagamentos, backup e recuperação, piloto e lançamento comercial.

### Critério de conclusão
Produto comercialmente utilizável, conteúdo autorizado, pagamentos confiáveis, controle de acesso e capacidade operacional mínima sustentável.

## 7. Fase 02 — Inteligência operacional (POST-MVP)

### Objetivo
Transformar dados operacionais em informações administrativas úteis.

### Capacidades
Dashboard geral, indicadores comerciais e financeiros, análise de assinaturas, retenção, consumo audiovisual, controle de custos, FinOps, infraestrutura e qualidade operacional. Priorizar indicadores críticos para a sustentabilidade do negócio.

### Dependências
Registro de dados essenciais desde o MVP, com finalidade definida, minimização, privacidade, integridade e retenção adequada. Controle financeiro, logs e alertas essenciais do MVP não são adiados.

### Critério de conclusão
Informações confiáveis para acompanhamento econômico e operacional.

## 8. Fase 03 — Search & Demand Intelligence (POST-MVP)

### Objetivo
Utilizar pesquisas e interesses como instrumentos de expansão do catálogo.

### Capacidades
Busca federada; TVmaze como fonte principal; cadastro automático de obras relevantes descobertas por pesquisa; controle de duplicidades; fichas sem mídia; tradução persistente para português; botão "Quero essa obra"; lista de desejadas; notificação de disponibilização pelo Radar; estatísticas de pesquisa; ranking e central administrativa de demanda; exportação de relatórios.

### Regras
Obra recém-cadastrada permanece indisponível para reprodução até incorporação autorizada de mídia. "Em breve" exige previsão confirmada. Consulta externa não deve comprometer desempenho da busca local. Metadados, imagens e traduções devem respeitar licenças, atribuição e condições de fontes. Preservar identidade da obra e separar procura bruta, usuários únicos e interesse explícito. Registrar também pesquisas sem resultado; não atribuir demanda a todos os resultados indistintamente.

### Critério de conclusão
Identificar e quantificar demanda por obras ainda indisponíveis.

## 9. Fase 04 — Acquisition Intelligence (POST-MVP)

### Objetivo
Aprimorar seleção de obras por demanda interna e qualidade percebida.

### Capacidades
Seleção de candidatas, exportação de indicadores agregados, pesquisa ampla na internet com IA, avaliações públicas, análise de reputação, divergências e limitações, ranking fundamentado, revisão administrativa e avaliação posterior do consumo.

### Estratégia
Inicialmente a análise pode ocorrer externamente à plataforma, com IA e pesquisa na internet. Não exigir APIs permanentes de ratings nem algoritmo fixo de ponderação. Documentar fontes, escalas, número de avaliações quando disponível, data e incertezas; não inventar avaliações. Utilizar dados agregados sem exportar identidade de clientes. Integrar agentes e automatizar somente quando justificado.

### Critério de conclusão
Recomendações fundamentadas para expansão do acervo; decisão humana final considera qualidade, demanda, diversidade, direitos e viabilidade.

## 10. Fase 05 — Expansão do entretenimento (POST-MVP)

### Objetivo
Ampliar universos e formatos conforme maturidade, demanda e viabilidade, respeitando a diretriz de especialização.

### Universos previstos
Doramas (inicial), minidoramas (primeira expansão adjacente), animes, mangás/manhwas, webnovels, filmes/séries e cultura. A ordem após minidoramas não é definitiva.

### Estratégia
Aprofundar primeiramente o acervo de doramas. Minidoramas poderão integrar o mesmo universo; eventual separação depende de maturidade do catálogo, demanda, sustentabilidade e política de transição. Novos formatos podem exigir componentes especializados de consumo. Não implementar leitores especializados antes de necessidade validada.

### Expansão comercial
Single Pass: um universo, R$ 9,90; Duo: dois, R$ 17,90; Triple: três, R$ 21,90; Full: todos elegíveis, R$ 24,99. Valores iniciais aprovados, sujeitos a revisão comercial futura. Oferta acompanha disponibilidade efetiva dos universos, conforme BUSINESS_MODEL.md.

### Expansão de canais
Aprimorar site responsivo e PWA, Telegram, WhatsApp, homologação Smart TV e aplicativos nativos quando justificados. Canais necessários ao MVP serão definidos em homologação própria; não presumir que todos sejam adiados. Respeitar políticas de distribuição e pagamento.

## 11. Fase 06 — Ecossistema cultural e comercial (FUTURE)

### Objetivo
Ampliar monetização por interesses despertados pelas obras.

### Áreas previstas
Comércio contextual, afiliados, publicidade identificada, patrocínio, produtos temáticos, cultura, gastronomia, idiomas, parcerias turísticas, eventos, experiências e produtos próprios/licenciados.

### Progressão comercial
Afiliados → parcerias → produção sob demanda → produtos próprios/licenciados → estoque quando justificado → marketplace quando houver demanda e capacidade.

Não interromper reprodução audiovisual dos assinantes com publicidade. Não utilizar propriedade intelectual sem autorização aplicável. Não assumir estoque ou operação logística/turística prematuramente.

## 12. Fase 07 — Consolidação empresarial (FUTURE)

Possibilidades: HANA Entertainment, Discovery, Media, Culture, Commerce, Travel, Brands e Platform. Podem evoluir para operações independentes se houver justificativa comercial, econômica e operacional; não constituem obrigação de criar divisões ou empresas.

Internacionalização depende de direitos territoriais, idiomas, pagamentos, demanda, custos e requisitos aplicáveis.

## 13. Critérios de evolução

Considerar maturidade funcional, capacidade operacional, qualidade da experiência, segurança, confiabilidade, demanda comprovada, retenção, sustentabilidade financeira, direitos disponíveis, capacidade de manutenção e custo de oportunidade. Quantidade de assinantes não constitui critério isolado. Metas quantitativas serão definidas posteriormente com dados e cenários verificáveis.

| Transição | Critério de referência |
|---|---|
| Fundação → MVP | Especificações e arquitetura suficientes |
| MVP → Dashboard | Operação funcional e dados essenciais registrados |
| Dashboard → Demanda | Indicadores confiáveis e necessidade de ampliar acervo |
| Demanda → Aquisição por IA | Volume de informação suficiente para orientar decisões |
| Novos universos | Especialização consolidada, demanda, direitos e viabilidade |
| Entretenimento → Comércio | Audiência engajada e interesse comercial demonstrável |
| Comércio → Consolidação | Capacidade operacional e resultado sustentável |

As fases são prioridades de referência, não dependências rígidas entre todas as capacidades. Expansão do acervo no universo existente é atividade contínua. Antecipações relevantes exigem decisão explícita.

## 14. Governança do roadmap

Versionar no repositório oficial. Cada capacidade deverá possuir identificador, descrição, fase, classificação, dependências, critérios de conclusão, estado e referência às especificações quando detalhada.

Alterações de fase ou antecipações relevantes deverão ser registradas como decisões. Agentes desenvolvedores devem respeitar capacidades autorizadas para a entrega corrente. Preservar rastreabilidade com MVP_SCOPE.md e documentos de requisitos e arquitetura.

## 15. Processo de revisão

Revisar diante de mudanças comerciais relevantes, evidências de demanda, restrições financeiras, requisitos legais, limitações de fornecedores, alterações tecnológicas, resultados operacionais e validação ou invalidação de hipóteses. Revisão não implica alteração automática do escopo vigente.

## 16. Decisões pendentes

Metas quantitativas de cada fase; volume mínimo e composição do acervo para lançamento e expansão; ordem dos universos após minidoramas; critérios financeiros de expansão; internacionalização; canais e homologação; grau de automação dos agentes; prioridade das atividades comerciais complementares; calendário.

A especialização é decisão aprovada. Os detalhes e limiares ainda não definidos não devem ser inventados pelos agentes nem tratados como condições de lançamento sem revisão.
