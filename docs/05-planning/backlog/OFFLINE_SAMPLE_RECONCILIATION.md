# INT-RECON-004 — Amostra offline com catálogo atual

Base: de8ab47, reconciliação de canais no rascunho #206; conjunto integrado em #207.
Autorização: integrar PRs pendentes preservando universos e árvore.
Referências: BO-02/03/04, FO-05, QA-001, ADR-DATA-001.

Reaproveitar apenas o delta de #193 sobre #192: quatro obras fictícias,
metadados editoriais em inglês/português, vídeos locais originais e galeria
isolada. Nenhum ativo de terceiros, tradução online, upload Bunny ou deploy.

Aceite: importar/revisar sem duplicação, criar obras/temporadas/episódios,
validar transferência e direitos antes da publicação exclusivamente no banco
descartável, pesquisar títulos em ambos os idiomas e verificar curadoria.
Os campos tipados e os episódios devem ser legíveis pelo serviço da árvore
persistente. Conferir codecs, duração, checksums, reprodução e salto dos quatro
MP4 e layout desktop/móvel sem requisições HTTP. CI obrigatório do head integrado.

O teste exige NODE_ENV=test e banco hana_test. Mantém as restrições do CI; a
execução Cloud requer HANA_SAMPLE_DISPOSABLE=1 e bancos em loopback com portas
isoladas. O operador deve provisionar bancos descartáveis antes de executar.
A galeria é artefato de teste, não uma página do produto nem um acervo publicado.

## Limites preservados

A transferência sintética da fila operacional usa ativos ligados a episódios;
a indexação administrativa usa categorias livres e referências externas. A
conciliação dessas mídias da fila com as categorias livres da árvore ainda deve
ser implementada antes de anunciar um fluxo único de ingestão real. A amostra
verifica compatibilidade das obras e dos episódios, não entrega esse conector.

Amostra offline não comprova transporte Bunny, callbacks, playback licenciado
real, tradução automática ou cadastro de profissionais persistente. Não altera
migrações, snapshots, tolerâncias, lockfile ou o painel atual.

## Evidência integrada · 21/12/2026

[PR #207](https://github.com/delmacy/hana-media-system/pull/207), main f8b290b,
head validado 7fc10fe. [CI](https://github.com/delmacy/hana-media-system/actions/runs/50805821084)
e [links](https://github.com/delmacy/hana-media-system/actions/runs/50805821302)
aprovados. A execução local também passou: quatro importações/revisões, busca
bilíngue, campos tipados/episódios da árvore, curadoria, integridade e reprodução
com salto dos quatro MP4, duas larguras e nenhuma requisição HTTP da galeria.
Alvos remoto, banco de desenvolvimento e modo produção foram recusados.

Os bancos descartáveis foram removidos após o teste. Nenhuma obra fictícia foi
adicionada aos cinco universos do banco de desenvolvimento. Nenhuma publicação
Bunny, mensagem real, cobrança, GitHub Pages ou deploy foi realizada.
