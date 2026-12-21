# ADM-CATALOG-005 — Bibliotecas e coleções por obra

Base: 436b01d. Decisão do proprietário: HANA — Produção e HANA — Testes,
uma coleção por obra em cada biblioteca. Preservar universos e árvore.
Referências: BO-03/04, ARQ-05, ADR-DATA-001, QA-001.

Escopo: registrar IDs numéricos das duas bibliotecas, vincular/desvincular GUID
 de coleção por obra/ambiente, persistir com revisão e auditoria SQL. Uma mesma
coleção não pertence a duas obras; produção/testes não compartilham biblioteca.
Trocar biblioteca com vínculos ativos é recusado. Vínculos não alteram títulos,
universos, temporadas, episódios, categorias, mídias ou direitos de reprodução.

Admin: configuração acessível no painel, seção Bunny Stream na ficha, mensagens
claras de pendência de verificação externa, confirmação para descartar rascunho e
para desvincular. Sem chaves de API no navegador, sem chamadas ao provedor.

Aceite: migração aditiva24 preserva1–23; upgrade/replay e constraints; persistência
após restart; permissões/MFA/CSRF; bibliotecas distintas, concorrência, unicidade,
ID inválido; árvore e edição existentes preservadas; layout móvel; CI completo.

## Evolução aprovada: amostra grátis por episódio

Disponibilizar episódios selecionados (por exemplo, dois) da própria obra como
amostra grátis. Não duplicar vídeos, criar outra obra ou uma biblioteca de amostras.
Implementação futura no controle de acesso SQL, sujeita aos direitos da mídia.
Ainda definir se exige conta, vigência/territórios e apresentação da conversão.
Este pacote não concede acesso gratuito nem muda assinatura, direitos ou playback.

## Evidência da entrega

Integrada pela [PR #209](https://github.com/delmacy/hana-media-system/pull/209).
Base integrada: 86a7c9adf8e847cbf0febef8c1de0ea4ee3d7d36. Head validado: 535d0e3.
[CI obrigatório](https://github.com/delmacy/hana-media-system/actions/runs/50813072210)
e [links](https://github.com/delmacy/hana-media-system/actions/runs/50813072208)
aprovados antes do merge.

- Lint, tipos, build, 218 testes Node sem skips, 42 componentes e 27 de governança.
- Chromium de identidade/biblioteca/canais; árvore nos modos local e MFA.
- Bibliotecas distintas, coleção exclusiva por obra, revisão concorrente, IDs
  inválidos, permissões, origem, desvinculação e persistência após restart.
- 48 E2E, incluindo snapshots intactos, 23 Cinema e painel de escopo móvel.
- Inspeção da captura móvel confirmou os dois ambientes legíveis. O teste agora
  detecta colunas estreitas e alturas incompatíveis com leitura normal.

Corrigidos durante a validação: diálogo fechava antes de recarregar o vínculo;
CSS da ficha herdado comprimia o segundo ambiente. Nenhum teste foi enfraquecido.
Execuções de CI de heads anteriores foram substituídas pela validação completa
do head final. Nenhum fornecedor externo foi acionado.

Cloud: migração24 aplicada, catálogo e cinco universos preservados, checksums1–23
intactos. Bibliotecas de desenvolvimento permanecem sem IDs até o operador
informá-los; fixtures não foram inseridas no acervo de desenvolvimento.
