# HANA · Migração da interface Cinema para Next.js

Base web [PR 185](https://github.com/delmacy/hana-media-system/pull/185) em 75d39fb. Referência visual [Pages](https://github.com/delmacy/hana-media-system/tree/60a94550fbf28f009da5acfe12fff469735053b9/prototypes/hana) em 60a9455. Escopo de frontend de PROD-002, SCR-001, NAV-001 e QA-001. Esta entrega não publica produção nem altera a API do ORCA.

## Sequência e critérios de aceite

| Etapa | Tela ou contrato | Entrega verificável |
|---|---|---|
| 1 | TPL-001/002/003, ENG-007 | App Router, rotas estáveis, dados tipados, componentes React compartilhados. Navegação Cinema por ponteiro, toque e teclado. Componentes de edição fora da rota do assinante. |
| 2 | PG-001/002/005, CARD-001, BLK-003 a 008 | Destaque, prateleiras, expansão contextual, favoritos, grade, lista, busca, países e gêneros. Parallax no eixo da rolagem, mouse e inércia restrita a Novidades. Redução de movimento. |
| 3 | PG-003/004, CARD-002, BLK-009 a 018 | Ficha, episódios e temporadas comuns ao player. Player Cinema com gestos, configurações, bloqueio, recuperação e continuidade. Nenhuma URL de mídia privada inventada. |
| 4 | PG-006 a 011, 019 a 026 | Biblioteca, conta, preferências, dispositivos, login, verificação, assinatura e pagamentos. Single de Doramas no lançamento. Preservar destino após autenticação e regularização. |
| 5 | PG-027 a 033 | Ajuda, relato, privacidade, termos, exclusão, mapa e rota ausente. Estados vazios, mensagens de falha e confirmação de ações. |
| 6 | PG-101 a 112 | Administrador reutiliza catálogo e ficha com controles adicionais. Obras, temporadas, ingestão, publicação, operações comerciais e suporte. Operações de teste isoladas da produção. |
| 7 | QA-001 | Manter regressões anteriores. Testar contratos, componentes e jornadas integradas em 320, 390, 412, 844 e 1366 px. Checar a aplicação compilada com dados de teste desativados e separação das edições. |

## Escopo de transição

Usar os componentes estáveis como padrão. Comparadores internos, variações descartadas e módulos pós-MVP permanecem no laboratório. Preservar links de desenvolvimento para cobertura de regressão. A aplicação real deve consumir apenas os dados fornecidos por adaptadores disponíveis. Não autorizar acesso por armazenamento local. Exibir indisponibilidade quando faltar integração. Os testes locais usam dados fictícios e mídia sintética somente no desenvolvimento.

## Entrega

Submeter por PR com os testes da aplicação e os novos testes de aceitação. Conferir o resultado de todos os jobs. A integração na main e a homologação física seguem separadas.

## Rotas e componentes

A implementação está em `apps/web/features/cinema`. A rota de servidor resolve os destinos públicos por lista permitida. O admin possui uma entrada separada e injeta seus comandos na mesma composição React da obra e do catálogo. O cliente recebe apenas a projeção do catálogo da prévia. Estado de edição, motivo e log ficam no módulo administrativo. A separação de código é verificada no build. As duas entradas usam a mesma aplicação Next.js. O armazenamento do navegador é compartilhado pela origem e não oferece isolamento de contas ou autorização.

| Páginas | URLs | Componentes e comportamentos |
|---|---|---|
| PG-001, 002, 005 | `/`, `/catalogo/doramas`, `/buscar` | Browse, Hero, Shelf, Expansion, Actions e Meta. Filtros combinados, destaque por gesto, prateleiras, grade, lista e modos de descoberta. |
| PG-003, 004 | `/obra/[slug]`, `/assistir/[slug]/[episodio]` | Hub, Episodes, Player, Gesture, Notes e Extras. Seleção de temporada, continuidade, bloqueio, tela cheia e controles de mídia. |
| PG-006 | `/biblioteca` | LibraryPage. Lista, progresso, concluídos e remoção com confirmação. |
| PG-007, 008, 011, 026 | `/login`, `/vincular`, `/conta/dispositivos`, `/verificar` | Access e Settings. Expiração, verificação, retorno e sessões de demonstração. |
| PG-009, 020, 021, 031 | `/conta`, `/conta/perfil`, `/conta/configuracoes`, `/conta/excluir` | Nome, legendas, continuidade automática, saída e pedido de exclusão simulado. |
| PG-010, 019, 022–025 | `/conta/assinatura`, `/conta/assinatura/retorno`, `/conta/passes`, `/conta/planos`, `/conta/pagamentos`, `/conta/regularizar` | Subscription. Oferta única, comparativo de planos, pendência, recusa, reenvio, ativação e cancelamento de renovação. |
| PG-027–030, 032, 033 | `/ajuda`, `/ajuda/relatar`, `/privacidade`, `/termos`, `/mapa` e fallback | Help, Links e NotFound. Relato local e textos provisórios. |
| PG-101–105 | `/admin`, `/admin/universos`, `/admin/obras`, `/admin/obras/[slug]`, `/admin/obras/[slug]/episodios` | Studio, EditorForm e Seasons. Edição, imagens, publicação e licenciamento por janela, estreia progressiva e lote de arquivos por nome. |
| PG-106–112 | `/admin/ingestao`, `/admin/curadoria`, `/admin/comercial`, `/admin/assinaturas`, `/admin/financeiro`, `/admin/usuarios`, `/admin/operacao` | Operations. Fila simulada, destaque e ordem, vigência de preço, renovação, conferência, suporte, retomada e auditoria local. |

## Execução e verificação

- Com as dependências instaladas, `npm exec --workspace @hana/web -- next dev` inicia a prévia. Abrir `/` e `/admin` na mesma origem. Usar informações fictícias. A confirmação local de alterações gera uma projeção de leitura. Reabrir a rota para conferir alterações em horários de vigência. O manifesto de imagens e os créditos ficam em `apps/web/fixtures/cinema/manifest.json`.
- Para consultar o catálogo de leitura, configurar no servidor `HANA_CATALOG_URL`, `HANA_CATALOG_SCOPE`, `HANA_CATALOG_TERRITORY` e `HANA_CATALOG_CHANNEL`. Em desenvolvimento usar também `HANA_LIVE_CATALOG=1`. A consulta textual passa por `searchCatalog`. As fichas usam `getCatalogWork` com o identificador retornado pela busca. A Home sem fonte de destaques apresenta uma busca e estado vazio.
- Executar `npm run lint`, `npm run typecheck`, `npm run build`, `node scripts/check-cinema-build.mjs`, `npm test`, `npm run test:components` e `npm run typecheck:e2e`. O teste do build copia os ativos públicos e estáticos para o pacote standalone e sobe o servidor gerado pelo Next.js com um serviço HTTP local efêmero, valida o contrato de leitura e bloqueia a regressão de rotas administrativas e arquivos de demonstração.
- Executar em sequência `npm run test:e2e` e `npx playwright test --config playwright.cinema.config.ts`. A suíte anterior ativa a prévia clássica em desenvolvimento. A segunda usa as rotas canônicas. As duas integram o job obrigatório de navegador. Cada alteração deve incluir a regressão do comportamento e dos consumidores afetados.
- Ainda dependem de integração os destaques, identidade e sessões reais, direitos, entrega autorizada do vídeo, progresso remoto, atendimento, cobrança e mutações administrativas. Sem esses contratos a versão de produção recusa operações e retorna 404 para o admin. Finalizar textos legais, revisão visual comparativa e homologação física antes da liberação.

## Movimento das imagens

A Home e as prateleiras usam as camadas do protótipo publicado em `60a9455`.
O deslocamento vertical acompanha a posição na janela, o horizontal acompanha a
prateleira e o mouse acrescenta deslocamento nos dois eixos, inclusive no destaque.
Apenas as imagens se movem. Textos, botões e áreas de toque mantêm sua posição.
O perfil `prefers-reduced-motion: reduce` desativa as transformações. O observador
de conteúdo e os listeners são removidos ao desmontar a tela.

A prévia Cloud abre `/` com `HANA_CLASSIC_PREVIEW=0` e `next dev` na porta 3000.
`/dev/home` permanece como prévia clássica. As operações demonstrativas usam dados
sintéticos, sem publicação externa.

## Prévia administrativa por workspace

O painel abre pelos universos. Cada universo oferece um workspace do Acervo,
com filtro de título e acesso à ficha. Uma obra pode estar em vários universos
sem duplicar seu registro. Os workspaces são contextos de navegação, sem criar
uma nova política de autorização ou isolamento de organizações.

A ficha reúne visão geral, formato filme/série, imagens e metadados, temporadas e
episódios, conteúdo principal de filme, trailers, créditos, publicação e direitos.
As alterações continuam exigindo motivo e confirmação. Arquivos de filme/trailer
são representados por seus nomes nesta prévia e não são enviados nem reproduzidos.
Notícias ficam fora desta etapa.

Os perfis em `/admin/perfis` são editoriais e administrativos. Representam pessoas
ou organizações, com nome e descrição opcional limitada a 280 caracteres. Não são
contas de clientes. Função e personagem pertencem ao crédito, e as participações
nos perfis são derivadas desses mesmos vínculos. Pessoas e organizações podem ter
várias funções e obras. Não há wiki, rede social ou perfil público nesta entrega.

Dados permanecem no navegador. Registros anteriores recebem o workspace Doramas
sem perder as obras, e o elenco das fixtures origina perfis de demonstração.
Nenhum endpoint, migração ou escrita em PostgreSQL/Neo4j foi incluído. Na etapa de
persistência, observar ADR-DATA-001 para Person/WorkCredit no grafo e
Universe/WorkUniverse e controles operacionais no PostgreSQL.

Esta entrega parte da main c6933aa. O PR #190 permanece separado, pois inclui
uma cadeia de identidade e biblioteca além desta prévia. Suas alterações de
Acervo precisarão ser reconciliadas com esta navegação antes de integrá-lo.

## Busca por identidade da obra

O Acervo exibe o ID existente da obra como Código HANA. O filtro aceita o código
completo, ignora espaços nas extremidades e diferenças de maiúsculas, e combina
com os filtros de título e workspace. A ficha permite selecionar o código para
copiar, mas não alterá-lo. Renomear a obra ou associá-la a outro universo mantém
a identidade. Os códigos curtos das fixtures permanecem preservados; novas obras
na prévia já recebem UUID por meio do cadastro existente.

Este é um identificador interno. Não comprova titularidade, licença ou registro
de direitos autorais. ISAN, EIDR e outros registros externos exigem origem,
validação e associação explícitas antes de serem apresentados como tais.

A ficha também aceita zero ou várias referências externas opcionais, com origem
e código informados manualmente. O Acervo combina o filtro de origem/código com
os filtros existentes. Referências repetidas na mesma origem são sinalizadas para
revisão, sem fusão automática. A prévia não consulta os emissores nem verifica
formato oficial ou direitos. Ver a [pesquisa e base de catálogo](../03-engineering/MEDIA_CATALOG_REFERENCE.md)
para as fontes públicas, o modelo próprio e as peças recomendadas para NestJS.
