# Evidências · Sprint 003

[Entrega #120](https://github.com/delmacy/hana-media-system/issues/120) · [Marco Sprint 003](https://github.com/delmacy/hana-media-system/milestone/3) · [Painel](https://github.com/users/delmacy/projects/9/views/4)

## Resultado de 17/12/2026

As três PRs de implementação e os três commits de integração na main passaram nos cinco checks do GitHub Actions. O job lint-type-test-build executou npm test com PostgreSQL 17 descartável e dados sintéticos. Os relatórios das suítes não indicaram testes ignorados. Os testes locais de banco ficaram pendentes até a execução no CI.

| Pacote | PR | Commit da PR | Integração na main |
|---|---|---|---|
| S3-01 | [#123](https://github.com/delmacy/hana-media-system/pull/123) | [418a3019](https://github.com/delmacy/hana-media-system/commit/418a3019aa554655837a1b0bf573a38147aac351) · [testes](https://github.com/delmacy/hana-media-system/actions/runs/50075105478/job/154380564661) | [36189c6a](https://github.com/delmacy/hana-media-system/commit/36189c6ad3d8ccddb8161ca52c7b983fdb5d99ea) · [testes](https://github.com/delmacy/hana-media-system/actions/runs/50075520927/job/154382039593) |
| S3-02 | [#124](https://github.com/delmacy/hana-media-system/pull/124) | [9f575e48](https://github.com/delmacy/hana-media-system/commit/9f575e48a8aaad1fc12bb2fd978c57225237bd01) · [testes](https://github.com/delmacy/hana-media-system/actions/runs/50081941793/job/154404783385) | [1d0bd558](https://github.com/delmacy/hana-media-system/commit/1d0bd558c4297a62b98a053f8992da0b7f6f798e) · [testes](https://github.com/delmacy/hana-media-system/actions/runs/50082253029/job/154405910173) |
| S3-03 | [#125](https://github.com/delmacy/hana-media-system/pull/125) | [44d3706b](https://github.com/delmacy/hana-media-system/commit/44d3706b94cb2a9ea0a37feb32336ec22e66e813) · [testes](https://github.com/delmacy/hana-media-system/actions/runs/50085828653/job/154418487829) | [c3f4bc7d](https://github.com/delmacy/hana-media-system/commit/c3f4bc7d7d3e4aa0b4b40d2642a05e847946572d) · [testes](https://github.com/delmacy/hana-media-system/actions/runs/50087273312/job/154423668072) |

**S3-01.** A suíte de banco passou nos 25 testes. Cobriu a atualização da v15 à v16, reaplicação, rollback, histórico inválido, repetição simultânea e conflito sem sobrescrita. A PR #109 permanece isolada.

**S3-02.** Os 20 testes de integrações passaram no Linux, inclusive o teste de links simbólicos omitido no Windows. O simulador preserva a referência ao recriar a instância e verifica a origem, a assinatura e a correspondência do recurso com o pedido.

**S3-03.** O CI confirmou os seguintes casos no workspace da API após o merge.

- test checkout uses authenticated account and trusted Single Pass price from PostgreSQL
- test checkout order key is stable under concurrent creation and rejects account or offer changes
- payment inbox records one pending row for simultaneous deliveries and a new Node process
- payment inbox rejects an invalid signature, unknown checkout, and account swap without writes or intent changes
- payment inbox rejects a swapped queried resource with a valid event signature and no writes
- payment inbox rejects a validly signed amount mismatch without writes or intent changes
- payment inbox rejects a validly signed currency mismatch without writes or intent changes
- payment inbox rejects pending and rejected mock events without writes or intent changes
- payment inbox rejects a valid other-order event reusing the stored event key without changing the original row
- payment inbox does not confirm receipt when durable inbox recording fails

**S3-04.** O QA independente avaliou o commit [44d3706b](https://github.com/delmacy/hana-media-system/commit/44d3706b94cb2a9ea0a37feb32336ec22e66e813) na tarefa `task_4763b912e116`. A coordenação constatou a mesma árvore integrada em [c3f4bc7d](https://github.com/delmacy/hana-media-system/commit/c3f4bc7d7d3e4aa0b4b40d2642a05e847946572d) e confirmou os checks e os casos da API na main. O [parecer e as limitações](DELIVERY.md) delimitam o aceite.
