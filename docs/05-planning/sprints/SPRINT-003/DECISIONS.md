# Decisões · Sprint 003

[Entrega #120](https://github.com/delmacy/hana-media-system/issues/120) · [Marco Sprint 003](https://github.com/delmacy/hana-media-system/milestone/3) · [Painel](https://github.com/users/delmacy/projects/9/views/4)

## 17/12/2026 · S003-v1

O PO aprovou a intenção persistente junto ao recebimento autenticado. O parecer do Product Manager analisou a main e os rascunhos. O Project Manager detalhou o DAG sem autorizar implementação.

- PdM — `run_eb4a8ca26bbf` e `task_6213e4731c4e`
- PjM — `run_aa078e8b22f3` e `task_1a9d8247f07d`
- Base — `2b66d41cfee4584275655170a56723bcfdbc85dd`

## Migrações · condicionante de S3-01

A main chega à v15. A [#109](https://github.com/delmacy/hana-media-system/pull/109) contém as versões 16 a 21 no commit ce7ba4d. A v20 trata somente a entrada de pagamentos. Não existe ali a intenção persistente. A tabela de histórico compara checksums. Não copiar a v20 isoladamente, aplicar o bloco inteiro ou editar uma versão já aplicada.

Proposta técnica para revisão pelo responsável de dados e pelo Guardião — verificar o histórico dos ambientes autorizados, reservar a próxima versão livre na main e reconciliar as versões ainda inéditas da #109 antes da integração. Se houver qualquer versão divergente já aplicada, interromper e elaborar migração de compatibilidade. Não apagar histórico. Provar banco limpo, upgrade da v15 e reaplicação.

## Contratos e cobertura

O PaymentProvider da base contém createIntent. O simulador concreto oferece outros métodos. S3-02 deve delimitar um contrato de teste sem depender de armazenamento volátil como fonte do pedido. O valor, a moeda e a referência provêm do registro confiável. Não aceitar um objeto de recurso incompatível com o identificador assinado.

O PjM propôs testes de integração. Como npm test roda nos workspaces e a API descobre dist/*.test.js, S3-03 inclui os cenários no workspace da API. S3-04 confere evidências de maneira independente. Sem testes em produção.
