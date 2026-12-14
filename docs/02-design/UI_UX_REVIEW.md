# Revisão UX/UI por página

**ID:** UX-001 | **Versão:** 1.0.0
**Escopo:** revisão de páginas e fluxos web do HANA Media System
**Referências:** [Design System](DESIGN_SYSTEM.md), [Screen Specifications](SCREEN_SPECIFICATIONS.md), [Component Registry](COMPONENT_REGISTRY.md), [Navigation Map](NAVIGATION_MAP.md), [Testing Strategy](../05-planning/TESTING_STRATEGY.md).

## Objetivo

Toda implementação ou alteração visual de uma página deve receber uma revisão UX/UI depois de montada. A revisão verifica aderência aos requisitos e componentes aprovados, hierarquia visual, equilíbrio, responsividade, acessibilidade e funcionamento das ações. O repositório segue como autoridade de requisitos; wireframes são referências visuais e não definem conteúdo fictício nem dimensões absolutas.

## Fluxo obrigatório

1. Identificar o requisito FO/BO, página PG, template TPL e componentes BLK/CARD/ELM/ENG no escopo da mudança.
2. Implementar a composição e os testes automatizados pertinentes.
3. Abrir a página no navegador em estado representativo e revisar os tamanhos mobile (360 × 800), tablet (768 × 1024) e desktop (1280 × 900). Incluir outro tamanho quando a página ou jornada exigir.
4. Comparar a interface com a especificação e, quando disponível, a referência visual correspondente. Registrar exceções e a razão.
5. Anexar ao PR capturas ou links de evidência nos tamanhos relevantes, resultado da lista de verificação e comandos/resultados dos testes. O revisor pode pedir correção ou registrar uma divergência aprovada antes do merge.

## Critérios de aceite

- [ ] A ordem e a hierarquia seguem a especificação da página; a ação principal está clara e aparece no primeiro viewport quando a jornada depende dela.
- [ ] Há equilíbrio entre título, filtros, conteúdo e ações; elementos repetidos ou concorrentes não desviam da tarefa principal.
- [ ] Em mobile, tablet e desktop, não há overflow horizontal de página, texto cortado, controles sobrepostos, áreas inacessíveis ou conteúdo encoberto pela navegação fixa.
- [ ] Densidade, recortes de imagem e largura de leitura permanecem adequados em todos os tamanhos revisados; o conteúdo adapta-se sem depender de medidas rígidas do wireframe.
- [ ] Os componentes usados correspondem aos IDs do registro; tokens compartilhados são usados, sem substitutos pontuais sem justificativa.
- [ ] Painéis/folhas de filtro podem ser abertos e fechados por controles convencionais e teclado; valores ativos são reconhecíveis e podem ser removidos sem reabrir o painel.
- [ ] Ações têm nome acessível, funcionam por teclado e toque, mostram foco visível e comunicam estado/resultado. Estados vazios, erro, loading e disabled são cobertos quando aplicáveis à mudança.
- [ ] Contraste, zoom/reflow, safe areas e movimento reduzido foram considerados conforme a superfície alterada.
- [ ] Testes automatizados protegem composição, ações e regressões dos consumidores afetados. A revisão visual manual complementa os testes; não os substitui.

## Registro no Pull Request

Use a seção UX/UI do modelo de PR para registrar página/IDs, tamanhos revisados, evidências e itens aprovados ou pendentes. Uma divergência que exija mudança de requisito ou arquitetura deve ser descrita como proposta e seguir o fluxo de decisão do projeto; a revisão visual não autoriza ampliar o MVP.
