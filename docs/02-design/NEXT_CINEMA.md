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
