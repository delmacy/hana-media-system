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

## 17/12/2026 · Autorização de execução e pré-condições

O PO autorizou S003-v1 após a publicação do plano na [PR #121](https://github.com/delmacy/hana-media-system/pull/121). O teto é de **420 minutos de agentes no total**, com uma tentativa por tarefa, somente Codex na assinatura existente e nenhum gasto adicional. O Guardião valida as dependências antes de cada liberação. A autorização termina nesta sprint. Não há autorização para reprocessamento automático, produção ou cobrança.

O Orca registrou o run `run_76f8fe29a635`. O Guardião (`task_cd79b496f07b`) condicionou a primeira etapa à confirmação da reserva pelo responsável de dados. O parecer de dados (`task_c0765230e2a0`) confirmou que a v16 está livre na linha da main, com restrições. Ambos avaliaram a base `c8af82d3ad44fb0fd7f6cf5924810867b9d2ec65`. O código até a definição da v15 é idêntico ao da #109 nesse ponto. A partir da v16, as linhas são incompatíveis.

### Condições para S3-01

1. A reserva dos recursos `migrations` e `commercial-schema` pertence exclusivamente a S3-01. A v16 proposta combina intenção e evento pendente. Somente bancos PostgreSQL efêmeros criados vazios no CI, com dados sintéticos, podem receber a migração. O cenário de atualização parte de uma v15 construída nesse ambiente.
2. Validar o histórico completo antes de aplicar alterações. Exigir um prefixo contínuo das versões conhecidas com checksums íntegros. Rejeitar lacunas, versões desconhecidas e divergências sem preencher, apagar ou reescrever o histórico. Testar rollback e ausência de efeitos parciais. A verificação atual de checksums isolada é insuficiente.
3. Manter o rascunho #109 e seus bancos isolados. Qualquer integração futura da #109 exige reconciliação das versões 16 a 21 e dos respectivos commits. Se houver versões divergentes aplicadas, interromper e planejar compatibilidade. Este plano não autoriza modificar o rascunho ou migrar bancos persistentes.
4. S3-01 permanece bloqueada até a publicação destas condições e a confirmação da reserva e do pacote na base atualizada. O despacho de S3-02 depende de evidência real de S3-01, e assim sucessivamente. A conclusão de um worker por si só não libera o sucessor.

## 17/12/2026 · Execução e aceite

O responsável de dados confirmou a reserva da v16 na base da PR #122 em `task_b72c06c7a86c`, atendendo à condição do Guardião em `task_c20af77c367b`. Os testes ocorreram em PostgreSQL 17 descartável. O rascunho #109 continua isolado.

O PO autorizou uma exceção apenas para S3-02 após a falha da primeira tentativa. O Guardião revalidou o pacote. O novo despacho usou esforço alto e até 89 minutos restantes do limite individual, sem aumentar os 420 minutos da sprint. Não há autorização de nova tentativa automática.

Antes de liberar S3-03, a coordenação conferiu um SHA divergente no resumo do Guardião. A mensagem final da tarefa `task_ecb868fbe17b`, a PR #124, a main e o pacote confirmaram a mesma base `1d0bd558c4297a62b98a053f8992da0b7f6f798e`.

O Guardião validou o encaminhamento da PR #125 para QA. A coordenação conferiu o aceite técnico, os checks no SHA da PR e novamente na main. O [resultado](DELIVERY.md) cobre apenas S003-v1. Nenhuma sprint seguinte foi autorizada.
