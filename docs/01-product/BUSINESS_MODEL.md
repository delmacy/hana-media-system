# HANA Media System — Business Model

**Versão:** 0.2.2  
**Identificador:** BUS-001  
**Status:** Base comercial registrada; família HANA Pass aprovada; demais hipóteses e regras pendentes de revisão quando indicadas  
**Data:** 2026-12-11  
**Dependência:** [PRODUCT_VISION.md](PRODUCT_VISION.md)

## 1. Objetivo

Estabelecer o modelo econômico, comercial e operacional do HANA: aquisição, conversão, retenção, monetização e expansão empresarial. O crescimento deverá ser progressivo, sustentável e orientado por demanda comprovada.

## 2. Modelo empresarial

O HANA adotará um modelo híbrido, inicialmente sustentado por assinaturas recorrentes e posteriormente complementado por atividades comerciais, publicitárias, culturais e editoriais.

### 2.1 Motor de aquisição

Feed público de descoberta, conteúdo promocional autorizado, redes sociais, compartilhamento de obras, informações sobre artistas e produções, conteúdo editorial e cultural, recomendações orgânicas, indexação pública de conteúdo permitido e campanhas de indicação.

### 2.2 Motor de sustentação

Receita recorrente de assinaturas de acesso ao acervo protegido. A assinatura deverá financiar custos operacionais, tecnológicos, administrativos e de licenciamento; receitas complementares futuras não devem ser pressupostas para justificar a sustentabilidade inicial.

### 2.3 Motor de expansão

Publicidade contextual, afiliados, produtos temáticos, coleções licenciadas, parcerias comerciais, experiências culturais, comissões turísticas e marcas próprias. A implantação dependerá de demanda comprovada e capacidade operacional.

## 3. Segmentação de usuários

- Visitante: sem autenticação; acesso a conteúdo público, descoberta e informações conforme direitos de distribuição.
- Registrado: autenticado sem assinatura ativa; funcionalidades gratuitas, interesses salvos, acompanhamento e comunicações autorizadas.
- Assinante: assinatura válida, consumo dos universos contratados, progresso e recursos incluídos.
- Inativo: assinatura expirada, cancelada ou sem validade; preservação da identidade, biblioteca, preferências e histórico conforme políticas de dados; acesso protegido condicionado à regularização.
- Parceiro comercial (futuro): pessoa ou organização autorizada a participar das atividades comerciais, editoriais, culturais ou publicitárias; fora do MVP.

## 4. Mercado inicial

Consumidores de entretenimento asiático, com doramas e minidoramas como mercados prioritários e localização inicial em português brasileiro. O lançamento comercial terá somente um universo; a seleção definitiva será registrada no MVP_SCOPE.md. A expansão geográfica e de universos deverá considerar demanda, direitos, custos, retenção, monetização, concorrência e capacidade operacional, comercial e jurídica. Não existe limitação geográfica permanente.

## 5. Aquisição

Priorizar mecanismos orgânicos e de baixo custo: conteúdo promocional autorizado, links compartilháveis, feed gratuito, comunidades, indicações, Telegram, WhatsApp, conteúdo editorial indexável e parcerias com criadores. Introduzir campanhas pagas após obter dados mínimos de conversão, retenção e margem de contribuição.

## 6. Conversão

Jornada de referência: descoberta → interesse → autenticação → oferta → pagamento → ativação → consumo.

Permitir exploração pública das obras antes da contratação, conforme direitos aplicáveis. Utilizar autenticação centralizada sem senha. Informar preço, periodicidade, conteúdo incluído, condições de acesso, renovação, cancelamento e restrições. Autorizar acesso mediante confirmação confiável do pagamento e vigência dos direitos.

## 7. Família HANA Pass — decisão aprovada

### 7.1 Grupos de passes

| Código | Nome comercial de referência | Universos | Preço mensal inicial (BRL) |
|---|---|---:|---:|
| HANA_PASS_01 | HANA Single Pass | 1 à escolha | 9,90 |
| HANA_PASS_02 | HANA Duo Pass | 2 à escolha | 17,90 |
| HANA_PASS_03 | HANA Triple Pass | 3 à escolha | 21,90 |
| HANA_PASS_FULL | HANA Full Pass | Todos os universos premium disponíveis | 24,99 |

Os quatro grupos e preços iniciais foram aprovados em 2026-12-11. Os preços são decisões comerciais iniciais, não comprovação de sustentabilidade econômica. Os pacotes poderão ser aprimorados posteriormente.

A rampa incremental é de R$ 8,00 do Single ao Duo, R$ 4,00 do Duo ao Triple e R$ 3,09 do Triple ao Full.

### 7.2 Composição

A conta é única. Os passes parciais representam quantidades de universos selecionáveis, não produtos separados para cada combinação possível. O Full Pass representa acesso integral aos universos premium disponibilizados, observados direitos de distribuição e condições comerciais aplicáveis.

A exploração do catálogo informativo e dos conteúdos públicos não depende de assinatura, conforme direitos aplicáveis. O acesso premium depende de entitlement vigente.

### 7.3 Disponibilização progressiva

**Decisão aprovada em 2026-12-11 — lançamento com um único universo.** O MVP comercial disponibilizará apenas um universo de conteúdo. Somente o Single Pass, a R$ 9,90/mês, será elegível para contratação no lançamento. Duo, Triple e Full Pass permanecerão definidos no catálogo comercial, porém indisponíveis para novas vendas até a expansão efetiva do acervo. A arquitetura e o painel comercial deverão permitir essa evolução sem exigir alterações estruturais ou nova publicação do frontend.

O universo inicial específico será confirmado em MVP_SCOPE.md; doramas tradicionais permanecem a referência proposta. Não implementar antecipadamente leitores ou experiências específicas dos demais universos como condição de lançamento.

Progressão de disponibilização proposta:

| Universos premium ativos | Passes ofertados |
|---:|---|
| 1 | Single |
| 2 | Single, Duo |
| 3 | Single, Duo, Triple |
| 4 ou mais | Single, Duo, Triple, Full |

Evitar vender um passe mais caro que não ofereça acesso ou benefício adicional. A programação de lançamento dos universos e passes será refinada no MVP_SCOPE e PRODUCT_ROADMAP.

### 7.4 Flexibilidade — regras propostas a detalhar

- Upgrade durante a vigência, mediante regras de cobrança definidas.
- Downgrade na próxima renovação.
- Troca de universos dos passes parciais na próxima renovação, sem cobrança adicional.
- Preservação do histórico dos universos anteriormente acessados.
- Inclusão de novos universos premium no Full Pass quando disponibilizados, conforme condições comerciais e direitos.
- Preferência por cobrança unificada, condicionada às capacidades do provedor.

Prorrata, efetivação das alterações, cancelamento, reativação, troca de universo, prevenção de abuso e casos de exceção deverão ser especificados em BUSINESS_RULES.md antes da implementação.

### 7.5 Independência entre catálogo e oferta comercial

Separar conceitualmente universo de conteúdo, plano comercial, versão da oferta, assinatura, direito de acesso (entitlement) e evento financeiro.

O catálogo de ofertas deverá permitir configuração e versionamento de preços, quantidade de universos, elegibilidade, vigência e condições, preservando contratos existentes quando aplicável. Não fixar a lógica comercial em componentes de interface nem criar um produto para cada combinação de universos.

O backend determina os direitos efetivos de acesso. A presença de uma obra no catálogo não autoriza automaticamente a reprodução.

### 7.6 Central de Gestão Comercial — decisão aprovada

O MVP deverá incluir um painel administrativo de controle comercial (HANA Commercial Manager), acessível exclusivamente a administradores autorizados, para ajustar pacotes e valores sem modificar código ou publicar novamente o frontend.

Escopo mínimo proposto para detalhamento em MVP_SCOPE, SCREEN_SPECIFICATIONS e BUSINESS_RULES:

- Consultar os grupos HANA Pass e suas ofertas vigentes.
- Configurar nome comercial, preço em BRL, quantidade de universos e disponibilidade para novas contratações.
- Configurar elegibilidade dos universos e modalidade integral, respeitando disponibilidade do catálogo.
- Validar alterações, apresentar resumo antes da publicação e versionar as ofertas comerciais.
- Preservar as condições dos contratos existentes; alterações de preço e benefícios de assinaturas vigentes exigem política contratual específica e fluxo próprio.
- Registrar autoria, data, valores anteriores e posteriores de cada alteração.
- Desativar ofertas para novas vendas sem revogar automaticamente direitos vigentes.
- Refletir no catálogo público e no checkout apenas ofertas publicadas e elegíveis. A publicação deve depender da consistência com o provedor de pagamento quando aplicável; falhas de sincronização não devem liberar ofertas inconsistentes.

O painel não deverá permitir editar diretamente pagamentos confirmados, conceder acesso sem autorização, alterar silenciosamente contratos ou ignorar as regras de cobrança. Promoções avançadas, segmentação, testes de preço e precificação automatizada ficam para evolução posterior.

A existência do painel para ajuste de pacotes e preços foi aprovada em 2026-12-11. Os comportamentos detalhados acima são propostas de engenharia e segurança a revisar, não aprovação automática de todas as regras comerciais.

### 7.7 Evolução

Planos anuais, familiares, acessos promocionais, combos, benefícios adicionais e novos pacotes poderão ser validados posteriormente. Não constituem requisitos obrigatórios do MVP. Não implementar um motor comercial genérico complexo sem necessidade demonstrada.

## 8. Pagamentos e canais comerciais

Integração desacoplada com provedores, considerando recorrência, cartão, Pix (incluindo recorrência quando disponível), webhooks, taxas, conciliação, cancelamentos, estornos, chargebacks, segurança e substituição do fornecedor.

Hotmart é candidata inicial, não seleção definitiva. Respeitar políticas comerciais e mecanismos de pagamento obrigatórios das plataformas de terceiros. O HANA centraliza permissões de acesso a partir de eventos financeiros verificados, independentemente do canal de aquisição.

## 9. Ciclo de vida comercial

Distinguir assinatura pendente, ativa, renovação pendente, pagamento recusado, cancelada com período vigente, expirada, estornada e suspensa. Cancelar a renovação não implica necessariamente perda imediata do período contratado. As regras de carência, estorno, inadimplência e reativação serão detalhadas em BUSINESS_RULES.md.

## 10. Retenção

Basear retenção em valor entregue, não em obstáculos ao cancelamento: continuidade entre dispositivos, histórico, progresso, biblioteca, descoberta, recomendações, acervo atualizado, acompanhamento de artistas, notificações autorizadas, calendário, qualidade de reprodução, facilidade de uso e conteúdo cultural.

## 11. Publicidade — evolução

Prateleiras comerciais, coleções patrocinadas, destaques identificados, cards de produtos, campanhas contextuais e conteúdo promocional no feed. Introdução após formação de audiência e validação de oportunidades. Identificar publicidade claramente, controlar frequência e evitar interrupções publicitárias na reprodução audiovisual de assinantes.

## 12. Comércio contextual — evolução

Explorar produtos e experiências relevantes aos interesses despertados pelas obras: vestuário, canecas, estampas, souvenirs, livros, gastronomia, produtos culturais, coleções temáticas, produtos oficiais/licenciados e experiências.

Progressão proposta: afiliados → parcerias → produção sob demanda → coleções próprias/licenciadas → estoque próprio quando justificado → marketplace quando houver demanda e capacidade. Respeitar direitos de imagens, marcas e personagens.

## 13. Cultura e turismo — evolução

Parcerias com viagens, destinos e locações, eventos, cursos de idiomas, gastronomia, museus, atrações e produtos regionais. Inicialmente privilegiar comissão e intermediação por parceiros habilitados, sem assumir prematuramente operação turística.

## 14. Estrutura de custos

- Fixos: infraestrutura mínima, domínios, ferramentas, administração, contabilidade quando aplicável, licenças fixas, manutenção e capacidade operacional permanente.
- Variáveis: transferência audiovisual, armazenamento associado ao crescimento do acervo, processamento, pagamentos, mensagens de autenticação, IA, royalties/licenciamento variável, atendimento, estornos e tributos incidentes.
- Investimentos: software, direitos de distribuição, catálogo, produção editorial, infraestrutura adicional, aquisição de usuários e novos segmentos.

Classificar custos por natureza, centro de custo e mecanismo gerador, distinguindo despesas fixas, variáveis e investimento conforme o contrato efetivo.

## 15. Economia unitária

Avaliar sustentabilidade por assinante, modalidade, universo, obra, canal de aquisição e período.

- ARPPU = receita recorrente reconhecida / quantidade média de assinantes pagantes.
- Margem de contribuição unitária = receita média por assinante menos custos e despesas variáveis atribuíveis.
- Ponto de equilíbrio aproximado = custos fixos mensais / margem de contribuição unitária positiva.
- CAC = despesas atribuíveis à aquisição / novos clientes pagantes da coorte ou período.
- LTV: margem de contribuição acumulada durante o relacionamento comercial, não simplesmente faturamento bruto.
- Consumo audiovisual: horas, bitrate, volume transferido, armazenamento, processamento e tarifas reais; considerar perfis intensivos e cenários adversos.

### 15.1 Cenário ilustrativo com os quatro passes

Hipótese de 1.000 assinantes: 40% Single, 20% Duo, 10% Triple, 30% Full. Receita bruta mensal: R$ 17.227,00. Ticket médio: R$ 17,227 (R$ 17,23 arredondado). Não é projeção de vendas ou lucro.

Os planos de menor preço exigem atenção especial ao custo por hora reproduzida. A diversificação de universos não implica aumento proporcional de horas consumidas, mas essa hipótese deverá ser medida.

## 16. Indicadores de desempenho

- Aquisição: visitantes únicos, registros, novos assinantes, CAC, conversão por canal, participação orgânica.
- Receita: MRR, ARPPU, receita complementar, margem de contribuição, renovação, inadimplência, estornos.
- Retenção: churn voluntário e involuntário, retenção por coorte, frequência, tempo de consumo, reativação, continuidade das obras.
- Audiovisual: custo por hora, transferência por assinante, armazenamento por obra, distribuição de consumo, falhas de reprodução, custo/utilização do acervo.
- Comércio complementar: conversão, comissão média, receita por usuário, margem por produto, rentabilidade de campanhas, receita por parceiro.

Cada indicador deverá ter definição consistente, fonte verificável e período de apuração.

## 17. Estratégia de crescimento

1. Validação: MVP, primeiras assinaturas, consumo medido, estabilidade, proposta de valor.
2. Sustentação: renovações, margem positiva, controle de custos, retenção e acervo autorizado.
3. Expansão de audiência: feed, conteúdo editorial, novos canais, universos validados e automação.
4. Diversificação comercial: afiliados, publicidade, parcerias, souvenirs e experiências.
5. Consolidação empresarial: marcas próprias, operações independentes, parcerias estratégicas, expansão geográfica e serviços para terceiros quando validados.

A transição entre estágios depende de capacidade financeira e operacional, não apenas de número de usuários.

## 18. Política de reinvestimento

Priorizar obrigações financeiras e legais, reserva operacional, estabilidade e segurança, manutenção e aquisição de acervo, melhoria da experiência, aquisição eficiente e validação de novos negócios. Percentuais ainda não definidos.

## 19. Restrições estratégicas

Não depender de um único canal de aquisição ou de receitas complementares futuras; não expandir infraestrutura ou estoque sem justificativa; usar automação determinística quando suficiente; considerar direitos, custo e demanda na expansão do catálogo; não desenvolver segmentos apenas por possibilidade técnica; preservar a experiência perante a publicidade; distinguir faturamento, lucro e caixa.

## 20. Validação econômica

Buscar evidências de pagamento real, renovação, margem positiva, custos audiovisuais controláveis, capacidade operacional, conformidade, retenção suficiente e possibilidade de crescer sem complexidade desproporcional. Metas numéricas dependem de estimativas financeiras e primeiras coortes.

## 21. Decisões pendentes e limites de aprovação

A família HANA Pass e os quatro preços iniciais estão aprovados. As demais seções consolidam o modelo discutido como base de trabalho, sem transformar propostas ainda não revisadas em requisitos obrigatórios.

- Identidade definitiva e tamanho do acervo do único universo inicial; cronograma de expansão e ativação dos demais passes.
- Provedor de pagamento e tarifas reais.
- Direitos e condições de licenciamento.
- Carência, inadimplência, estorno e reativação.
- Limites de dispositivos e reproduções simultâneas.
- Política de experimentação, promoções e conteúdo integral gratuito.
- Prorrata, trocas de universos, alterações contratuais e regras de vigência.
- Critérios quantitativos de passagem entre estágios.
- Reserva operacional, reinvestimento e sustentabilidade por plano.

Nenhuma hipótese financeira é resultado operacional comprovado.
