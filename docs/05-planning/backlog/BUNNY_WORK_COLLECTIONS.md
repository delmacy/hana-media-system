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
