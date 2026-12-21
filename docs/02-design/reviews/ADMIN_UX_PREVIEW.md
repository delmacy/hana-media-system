# UX-ADMIN-002 · Navegação e edição da prévia administrativa

Base da implementação `075dcd1650b2a1343e22d4be8d0a34264164e3f0`.
Escopo aprovado pelo proprietário após UX-ADMIN-001. Referências DS-001, CMP-001,
TPL-002, BLK-101/102, BLK-104/105, OVL-006, PG-101..112.

## Comportamento

- O formulário editorial permanece montado ao solicitar confirmação. Voltar à
  edição, fechar a confirmação ou pressionar Escape preserva campos e arquivos.
- Fechar uma ficha modificada pede confirmação de descarte. O salvamento informa
  explicitamente que os dados foram salvos na prévia local.
- Todas as áreas compartilham navegação e indicação de seção ativa. Em celular,
  um botão com a seção atual expande o menu; em desktop, as áreas ficam visíveis.
- O acervo mantém universo e busca na sessão da aba. Os filtros por códigos são
  recolhíveis e indicam quando estão ativos. Limpar busca preserva o universo;
  o estado vazio também oferece buscar em todos os universos.
- As abas da ficha têm vínculo com o painel, foco único e navegação por setas,
  Home e End.
- Controles, títulos, espaçamentos e superfícies administrativos usam estilos
  limitados a `.studio`, sem alterar a apresentação do catálogo consumidor.

## Limites

Continua sendo uma prévia de desenvolvimento com fixtures e armazenamento local.
Não adiciona API, autenticação, upload real, cadastro persistente no servidor,
notícias, wiki ou funcionalidades sociais. Filtros são locais à aba, não links
compartilháveis. O aviso de descarte cobre o fechamento do editor; não é um
mecanismo de recuperação após fechar a aba do navegador.

## Aceite e regressão

`tests/e2e/admin-ux.spec.ts` verifica preservação de título, sinopse e arquivo ao
voltar da confirmação, proteção de descarte, salvamento local, busca no retorno,
abas por teclado, primeiro resultado visível no celular, navegação operacional e
reflow em 320 px. Executar também tipos, lint, componentes e suíte E2E existente.
Não atualizar referências visuais nem tolerâncias para aprovar esta mudança.
