# INT-RECON-002 — Operações preservando universos e árvore

Base: 2141c13, após #202. Autorização: integrar os PRs pendentes e preservar a
administração atual. Referências: BO-02–09, FO-09/12, QA-001, ADR-DATA-001.

Reconciliar o delta de #191 sobre #190; aproveitar correções úteis de #190 sem
substituir PersistentStudio/MediaExplorer/WorkspaceDashboard. A administração
por universo permanece a entrada para o acervo. Operações complementares têm
permissões próprias e não concedem acesso por uma sessão de consumidor.

Manter migrações 1–20; operações recebem v21. Preservar campos tipados de obra,
gêneros, categorias livres e serialização da projeção. Acrescentar metadados
editoriais sem apagar o catálogo atual. Nenhum envio real, cobrança ou publicação.

Aceite: lint/tipos/build, banco novo e upgrade/replay, permissões, sessão e
revalidação de reprodução, operação sintética integrada, árvore persistente,
regressões de navegador e CI obrigatório. Documentar as partes superadas de #190
e o que permanece dependente de #192/homologação. Atualizar o planejamento após
integração, sem elevar gates incompletos. Não modificar snapshots ou lockfile.

## Conciliação e regressões

- #190 introduzia um Inventory na prévia antiga. A entrada de acervo foi superada
  por #199–201; a árvore e os perfis profissionais da prévia são preservados.
- Operações complementares ficam acessíveis em `/operador`; com os dois módulos
  habilitados, `/admin`, universos e obras continuam no painel persistente.
- O relatório de órfãos agora usa joins explícitos: `media_asset.work_id`, adicionado
  em v19 da main, tornava ambíguo o `USING(work_id)` da branch antiga.
- A validação reproduziu falha de um item em lote de 50: um vínculo pendente sem
  dependência no grafo interrompia a projeção de itens independentes. O evento
  permanece pendente; consumidores reivindicam linhas com `FOR UPDATE SKIP LOCKED`
  e só confirmam após commit no grafo. Regressão cobre atraso, concorrência e replay.
- Metadados operacionais e campos tipados da árvore compartilham a mesma autoria;
  gênero, tipo, país e resumo não são substituídos por uma cópia divergente.

Validação em andamento. Falhas anteriores permanecem em logs locais; não há
aceite de #191 nem homologação real até aprovação das regressões e do CI.
