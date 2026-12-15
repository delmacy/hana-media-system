# Estúdio de design HANA

VIS-087-08 · Base de design f538192 · DS-001, CMP-001, SCR-001, UX-001 e QA-001.

Abra o [estúdio](../../prototypes/hana/pages-index.html). No GitHub Pages ele é a página inicial. Para uso local abra pages-index.html, pois o index.html original é histórico.

## Ajustar e testar

1. Em [Preview](../../prototypes/hana/preview.html), navegue e teste os botões. Use o seletor de telas para ir direto à rota desejada.
2. Entre no [Editor](../../prototypes/hana/preview.html#editor) e clique em um elemento ou acione um controle com Enter ou Espaço. A seleção substitui a ação normal. A caixa exibe o seletor Aplicar a e as propriedades disponíveis. Aplicar mantém a alteração no rascunho. Cancelar, fechar ou Esc desfazem a edição em curso.
3. Volte para Preview para testar a interação na mesma tela. Ver referência compara com a configuração inicial ou com a versão fixada. Ajustes reúne os controles globais, notas, versões e materiais de consulta.
4. Fixar versão substitui a única referência salva neste navegador e origem. Exporte o JSON antes de substituir uma versão que queira manter. Recuperar versão substitui o rascunho. A exportação usa a versão fixada. A importação abre um rascunho e aceita os arquivos v1 anteriores com padrões para os novos campos. O arquivo não inclui imagens ou sessão.

## Pedidos de correção

No Editor, selecione um elemento, escolha o alcance e escreva em **Instrução para o Codex**. Aplicar registra o pedido, mesmo sem alteração de estilo. A caixa mostra a instrução existente daquele elemento e alcance. Para revisá-la, selecione o alcance marcado com “com pedido”. Editar e aplicar substitui o texto. Cancelar preserva o pedido anterior.

Abra **Pedidos** para revisar, remover uma instrução sem desfazer os estilos, copiar o mapa ou baixar o JSON atual. O mapa contém os pedidos, ajustes globais, exceções e notas. Cada item de instructions identifica rota, componente ou categoria visual, referência da ocorrência, largura simulada, alcance e texto. O mapa é uma entrada de revisão, sem execução automática de texto.

Após aplicar, o rascunho é guardado no navegador e origem atuais. Fixar versão inclui os pedidos. Recuperar versão ou importar um JSON substitui o rascunho. Arquivos antigos sem instructions abrem sem pedidos. O GitHub Pages não recebe o conteúdo. Para solicitar correções, mantenha a aba disponível ao Codex e peça a leitura de Pedidos. Em outro aparelho, envie o mapa pelo chat.

## Alcance da edição

- **Só este elemento** é a opção inicial. A ocorrência é identificada por rota e posição na estrutura do protótipo, incluindo a ação e seção quando disponíveis. Alterações estruturais futuras podem exigir remapeamento.
- **Todos do mesmo tipo** aplica a mudança em todas as telas. Cards de obra e episódio têm tipos separados.
- **Sistema inteiro** atualiza os padrões para todos os elementos compatíveis com a propriedade. Por exemplo, cantos dos cards afetam obras, episódios e artistas. Ajustes gerais usam o mesmo alcance.

Troque o alcance antes de aplicar para comparar os resultados. A alteração mais ampla substitui exceções somente nas propriedades modificadas dentro daquele alcance. Cancelar restaura o estado anterior. Fixar versão salva os padrões e exceções. No JSON v1, choices guarda os padrões e overrides guarda tipos e ocorrências. Arquivos anteriores sem overrides permanecem válidos.

 A marca, os títulos, textos, menus e cards usam as fontes do catálogo comum. Botões primários permitem estilo, brilho, raio e peso. Ícones de ação têm fundo, tamanho e raio. Cards compartilham fonte, brilho e raio. A etiqueta de país das obras permite movimento. O botão Pular abertura controla a aparência do indicador. Mudanças na composição tipográfica são globais. A edição não altera textos, destinos, regras de negócio ou conteúdo individual.

## Organização das referências

Tipografia, anatomia de cards, cores, temporizadores e acervo são consultas auxiliares. Alterações em outra aba não são sincronizadas. O espectador e o laboratório espacial já compartilham o mesmo runtime usado no estúdio. Soft Cinematic e o original são comparativos históricos. Os links diretos e suas verificações foram preservados fora da navegação principal.

## Escolher uma camada

No Editor, clique no componente e abra **Camada**. Escolha o alvo do toque, um contêiner acima dele ou um dos elementos internos exibidos. É possível descer pelos filhos repetindo a seleção. O contorno lilás indica a camada ativa. Aplique ou cancele o rascunho antes de mudar de alvo.

Exemplo em [Entre Dois Mundos](../../prototypes/hana/preview.html?obra=entre-dois-mundos#PG-003). Toque em um episódio e escolha **Contêiner de episódios · BLK-012**. Para remover a moldura, selecione **Borda → Sem borda**. Para mudar a distância entre a moldura e os cards, ajuste **Espaço interno**. Para editar somente a grade, escolha **Grade de episódios** antes de fazer ajustes.

As camadas HTML oferecem borda, cor da borda, cantos e espaço interno. O escopo de sistema dessas quatro propriedades se limita aos painéis compatíveis. A cor só aparece em bordas visíveis. Elementos gráficos internos, como caminhos SVG, podem receber instruções. Pseudo-elementos CSS pertencem à camada que os desenha. O mapa JSON registra o caminho da camada e o componente associado.

## Entrega ao frontend

Anexe o JSON, SHA do laboratório, [captura desktop](evidence/preview/desktop.png), [captura mobile](evidence/preview/mobile.png) e desvios à issue de design. A fixação local não concede aprovação. Após aceite, versionar a decisão e atualizar os registros canônicos aplicáveis via PR. Implementar por componente em Next.js com testes e comparação visual.

Edite sources e shared. Execute `node prototypes/hana/build-prototypes.mjs`, `node prototypes/hana/build-prototypes.mjs --check` e `node prototypes/hana/preview.smoke.mjs`. O workflow verifica PRs para a branch de design e publica somente a partir dela.
