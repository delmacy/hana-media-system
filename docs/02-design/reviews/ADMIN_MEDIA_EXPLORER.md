# UX-ADMIN-003 · Explorador de mídia da obra

Base `3624d9d89e887aba30eaebcaafcb6d603ff51b5e`. O proprietário solicitou uma
árvore semelhante a um explorador de arquivos, com adição contextual de mídia.
Referências DS-001, CMP-001, PG-104/105, BLK-109/111.

A ficha abre em Mídias. Uma lista hierárquica de pastas expansíveis reúne
Temporadas → Episódios, Filmes, Trailers, Thumbnails, Fotos, Bastidores e Spin-offs.
Os botões + têm nomes acessíveis e ficam junto à pasta de destino. Selecionar um
item mostra detalhes no painel ao lado; no celular os painéis ficam empilhados.
A expansão usa botões com aria-expanded e listas nativas, sem declarar um widget
ARIA tree incompleto. Enter/Espaço ativam os botões; Tab percorre os controles.

O usuário adiciona temporadas vazias e episódios individualmente. O formulário
permanece aberto durante a confirmação, preservando texto e arquivo se ela for
cancelada. Alternar as abas da ficha também preserva esse formulário. Temporadas duplicadas são rejeitadas. A edição em lote anterior continua
acessível. Visão geral, créditos e publicação permanecem disponíveis na ficha.

As mídias têm vínculo estável com a obra. Fotos e thumbnails podem também apontar
para um episódio e aparecem dentro dele na árvore. PNG, JPEG e WebP de até 2 MB
podem ser visualizados e guardados apenas no navegador. Vídeos guardam somente o
nome do arquivo. Episódios adicionados com vídeo entram na fila simulada existente.
Remover um anexo afeta apenas aquele registro e mantém confirmação com motivo.

Spin-off nesta prévia é uma categoria de mídia complementar. Não cria outra obra
nem representa ainda uma relação entre obras. Fotos e thumbnails do explorador
não substituem automaticamente capa/fundo da obra ou as imagens do catálogo.
Os anexos antigos Filme/Trailer continuam legíveis sem migração; novos campos são
opcionais. Não há alteração de banco, API, upload real ou direitos de publicação.

Regressões em `tests/e2e/admin-media-explorer.spec.ts` cobrem temporadas, episódios,
retorno da confirmação, thumbnail vinculada e recarregamento, todas as categorias,
isolamento entre obras, celular e rejeição de temporada duplicada/imagem inválida.
Os testes existentes acompanham a navegação pela aba Mídias e mantêm as verificações
de identidade, vínculos, publicação local e preservação de rascunho.
