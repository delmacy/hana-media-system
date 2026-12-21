# INT-RECON-001 — Login e progresso por conta na main atual

Base: de563fc69c66c52b43b071e4325462de3c71d1cd.
Autorização do proprietário: reconciliar o planejamento e integrar as entregas
pendentes, começando por login e progresso, preservando painel e árvore.
Referências: FO-09/10/12, WP-04-01/06, GATE-02B/04, ADR-DATA-001, QA-001.

## Recorte

Recuperar os deltas de #188 (d06bf18 → 02f5921) e #189 (02f5921 → e30282e),
sem substituir a aplicação pela árvore antiga das branches. Manter #199–201:
universos, árvore, categorias livres, mídia local e indexação em lote.
Migrations 1–19 da main são imutáveis; biblioteca e progresso recebem v20.
Integrar identidade de consumidor, isolamento de contas, sessões, favoritos,
preferências, retomada e controle de revisão. Consumo não concede papel editorial.

## Aceite

- Testar atualização v19 → v20 preservando cadastro administrativo existente,
  banco novo e replay. Não modificar checksums de migrations já integradas.
- Verificar login, sessão, revogação, favoritos, histórico/progresso, seek e
  concorrência em PostgreSQL descartável, com canal e mídia sintéticos.
- Repetir a jornada do painel/árvore com API e bancos reais descartáveis.
- Lint, tipos, build, componentes, E2E e checks obrigatórios no head atual.
- Atualizar scope-status.json e gerar as vistas, sem declarar homologação externa.

## Continuidade

Depois deste recorte, reconciliar #190–193 contra a nova main. #190 pode estar
superada nas mudanças de UI: preservar apenas lacunas úteis, nunca restaurar a
administração anterior. #191/192 possuem migrations dependentes que precisam
ser renumeradas sem modificar o histórico aplicado. Evidências de branches não
substituem o CI da integração. Sem produção, cobranças, envio de mensagens,
Bunny real ou worktrees nesta execução.

## Evidência local da reconciliação · 21/12/2026

- `npm run check`: lint, tipos, build, 207 testes Node sem skips e 40 testes
  de componentes passaram com PostgreSQL e Neo4j descartáveis.
- `node --test scripts/validate-agent-packet.test.mjs`: 27 testes passaram.
- `node scripts/check-cinema-build.mjs`: isolamento das rotas compiladas passou.
- `NODE_ENV=test node scripts/check-web-identity.mjs`: login por canal sintético,
  cookies, origem, permissões, sessões próprias, revogação, favoritos, preferências,
  reserva de reprodução, retomada, retrocesso, conflito e conclusão passaram.
- A migração v20 foi testada após v19, com falha induzida, rollback e replay;
  categorias, concessões editoriais e checksums 1–19 foram preservados.
- Após pausar o Next dev da porta 3000, passaram a jornada administrativa
  persistente com identidade habilitada, 48 E2E, 21 Cinema (incluindo parallax)
  e o painel móvel de escopo. O frontend foi reaberto e respondeu HTTP 200.
- [PR #202](https://github.com/delmacy/hana-media-system/pull/202) integrada
  em 2141c13, árvore idêntica ao head 33de731 aprovado.
  [CI](https://github.com/delmacy/hana-media-system/actions/runs/50799616340)
  e [links](https://github.com/delmacy/hana-media-system/actions/runs/50799616492)
  passaram. #188–189 encerradas como substituídas por esta reconciliação.

Os testes de canal e mídia são sintéticos. Esta fatia não habilita envio real de
códigos, pagamento real ou distribuição Bunny. O painel de escopo referencia
a integração; gates de homologação continuam pendentes.
