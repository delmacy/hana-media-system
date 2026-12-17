# Retrospectiva · Sprint 003

[Entrega #120](https://github.com/delmacy/hana-media-system/issues/120) · [Marco Sprint 003](https://github.com/delmacy/hana-media-system/milestone/3) · [Painel](https://github.com/users/delmacy/projects/9/views/4)

## Tempo de agentes

A coordenação contabilizou 54 dos 420 minutos autorizados a partir dos horários de despacho e conclusão no Orca, incluindo 16 minutos de validações. O cálculo arredonda cada intervalo do despacho ao resultado para cima. Restaram 366 minutos sem autorização de uso em outra sprint. Não houve medição de tokens.

| Pacote | Limite (min) | Consumo (min) | Tentativas |
|---|---:|---:|---:|
| S3-01 | 120 | 15 | 1 |
| S3-02 | 90 | 11 | 2 |
| S3-03 | 120 | 11 | 1 |
| S3-04 | 90 | 1 | 1 |

Entre o primeiro despacho e o parecer do QA decorreram 87 minutos. Os intervalos medidos dos agentes somaram aproximadamente 47 minutos antes do arredondamento. Os demais 40 minutos incluem coordenação, esperas, CI, preparação e decisão sobre a exceção. A medição não inclui as verificações posteriores na main.

## Retrabalho

O primeiro executor de S3-02 encerrou após diagnosticar o simulador. A segunda tentativa, autorizada apenas para esse item, incluiu a criação explícita do arquivo e testes de contrato. Nos próximos pacotes, identificar arquivos novos e exigir um exemplo de aceite testável. Manter o SHA como dado verificável e compará-lo com o commit efetivo antes do despacho.

## Registro do Orca

Run `run_76f8fe29a635`. Os resultados abaixo são dos agentes. A evidência de integração está em [TEST_EVIDENCE.md](TEST_EVIDENCE.md).

| Pacote | Tarefa | Despacho | Resultado | Minutos |
|---|---|---|---|---:|
| G-S003-v1 | task_cd79b496f07b | ctx_647e74fd0bc7 | succeeded | 2 |
| D-S003-v1 | task_c0765230e2a0 | ctx_818d600dd5e4 | succeeded | 2 |
| GATE-S3-01 | task_c20af77c367b | ctx_e0311f34a1a1 | succeeded | 2 |
| RESERVA-S3-01 | task_b72c06c7a86c | ctx_ac6baa4f0dac | succeeded | 2 |
| S3-01 | task_07beaec7de0e | ctx_4b3e21448031 | succeeded | 15 |
| GATE-S3-02 | task_f3f22632d0b5 | ctx_fb7b26a461ec | succeeded | 2 |
| S3-02 | task_971df75bd4ef | ctx_f6b0af8456fa | failed | 1 |
| GATE-S3-02-R2 | task_953e60e53e67 | ctx_45406d77188a | succeeded | 2 |
| S3-02-R2 | task_3c8870de4ac2 | ctx_0e609fbd18c8 | succeeded | 10 |
| GATE-S3-03 | task_ecb868fbe17b | ctx_cc591423c1a0 | succeeded | 2 |
| S3-03 | task_5f6f106853e0 | ctx_5383528838f6 | succeeded | 11 |
| GATE-S3-04 | task_ddc83a15d9c9 | ctx_3cbd08d8fbf2 | succeeded | 2 |
| S3-04 | task_4763b912e116 | ctx_d4f9fa758dea | succeeded | 1 |
