# PLN-007 · Execução modular de DEV

Acompanhe os critérios no [plano original](MVP_MODULAR_DEV.md), os [contratos de ensaio](DEV_CONTRACTS.md) e o [roteiro de homologação e reversão](../04-infrastructure/STAGING_REHEARSAL.md). O estado DEV se limita ao cenário sintético verificado. Parcial indica uma decisão ou evidência em aberto. Externo identifica uma etapa que exige ambiente, provedor ou autorização do responsável.

## Resultado do ciclo em 23/12/2026

Base de partida [e7a1a9e](https://github.com/delmacy/hana-media-system/commit/e7a1a9e) e [integração a61062d](https://github.com/delmacy/hana-media-system/commit/a61062dfe927a3beb2e357ec61fb125caffff804). Consultar [CI da integração](https://github.com/delmacy/hana-media-system/actions/runs/51345627754) e [validação estendida com manifesto](https://github.com/delmacy/hana-media-system/actions/runs/51345642844). Foram exercitados 22 pacotes de DEV. C01, E02 e F01 permanecem parciais. Os oito pacotes de homologação e produção não foram acionados.

| Execução local | Evidência |
| --- | --- |
| Módulos, componentes e checkout | 241 testes dos módulos sem skips, 44 de componentes, 23 de checkout offline e 15 de DEV. Suítes com cenários sobrepostos. |
| Navegador | 48 E2E, incluindo as duas referências Linux inalteradas. Jornada de identidade e compra simulada em Chromium com retomada em 390 × 844. |
| Operação | PostgreSQL 17.7 e Neo4j Community 5.26.21 em destinos descartáveis. Restauração e conferência em 56,628 s na repetição com a migração 29. |
| Carga LT-001 | Cinco usuários sintéticos, cem decisões SQL aquecidas em lotes concorrentes. p95 de 126 ms e p99 de 133 ms na repetição. Sem erro de decisão. Não estima capacidade do servidor. |
| Preparação | 31 testes de governança, manifesto e pré-validação. Conferir a configuração com `npm run check:staging`. |

## Evidência por tarefa

| ID | Estado | Evidência | Resultado e limite |
| --- | --- | --- | --- |
| A01 | DEV | [#216](https://github.com/delmacy/hana-media-system/pull/216), [#222](https://github.com/delmacy/hana-media-system/pull/222) | Matriz de identidade, cadastro, vínculo, recuperação e revogação. Exceções identificadas. |
| A02 | DEV | [#216](https://github.com/delmacy/hana-media-system/pull/216), [#220](https://github.com/delmacy/hana-media-system/pull/220) | Pedido, pagamento, assinatura, passe e datas separados. Definições comerciais em aberto registradas. |
| A03 | DEV | [#216](https://github.com/delmacy/hana-media-system/pull/216) | Identificadores estáveis, licença, três episódios, legenda, trailer, imagem e item sem vínculo. |
| A04 | DEV | [#216](https://github.com/delmacy/hana-media-system/pull/216) | Bancos descartáveis e simuladores. A suíte test:dev bloqueia saídas TCP do processo Node para fora do loopback. |
| A05 | DEV | [#216](https://github.com/delmacy/hana-media-system/pull/216), [#218](https://github.com/delmacy/hana-media-system/pull/218), [#221](https://github.com/delmacy/hana-media-system/pull/221) | Inventário de riscos, responsáveis por função e metas experimentais de duração e recuperação. |
| B01 | DEV | [#216](https://github.com/delmacy/hana-media-system/pull/216) | Criar conta exige intenção própria, telefone normalizado e prova válida. Testes de concorrência, expiração e repetição. |
| B02 | DEV | [#217](https://github.com/delmacy/hana-media-system/pull/217), [#223](https://github.com/delmacy/hana-media-system/pull/223) | Origens, sessões, concessões, MFA recente, negações e auditoria por operação. |
| B03 | DEV | [#217](https://github.com/delmacy/hana-media-system/pull/217) | Versões, preço e ativação com mapeamento. Apenas Single Pass Doramas mensal em BRL. |
| B04 | DEV | [#211](https://github.com/delmacy/hana-media-system/pull/211), [#219](https://github.com/delmacy/hana-media-system/pull/219) | Árvore, reimportação de 50 obras, códigos opcionais, validação, conflitos, coleção e lacunas. |
| B05 | DEV | [#218](https://github.com/delmacy/hana-media-system/pull/218) | Operações correlacionadas por identificador e cópias nativas de cada banco sintético. |
| C01 | Parcial | [#217](https://github.com/delmacy/hana-media-system/pull/217), [#222](https://github.com/delmacy/hana-media-system/pull/222) | E-mail verificado opcional, revogação, dispositivos, suspensão e protocolos. Falta política de troca do número e recuperação excepcional. |
| C02 | DEV | [#217](https://github.com/delmacy/hana-media-system/pull/217), [#220](https://github.com/delmacy/hana-media-system/pull/220) | Pedido autenticado com preço no servidor, idempotência e checkout simulado. |
| C03 | DEV | [#219](https://github.com/delmacy/hana-media-system/pull/219) | Fila local persistente, checksum, FFprobe, repetição seletiva, falhas e revisão. MP4 e WebVTT vinculados ao episódio. |
| C04 | DEV | [#221](https://github.com/delmacy/hana-media-system/pull/221) | Amostra de dois episódios com licença explícita em teste, terceiro negado. Sem ativar gratuidade ao público. |
| C05 | DEV | [#216](https://github.com/delmacy/hana-media-system/pull/216), [#222](https://github.com/delmacy/hana-media-system/pull/222) | Provas e recibos simulados de canais, vínculo explícito e sessões em navegadores separados. |
| D01 | DEV | [#220](https://github.com/delmacy/hana-media-system/pull/220) | Assinatura do webhook, verificação do recurso, um passe e conciliação de pedido perdido em sandbox simulado. |
| D02 | DEV | [#219](https://github.com/delmacy/hana-media-system/pull/219), [#223](https://github.com/delmacy/hana-media-system/pull/223) | Calendário com confirmação, concorrência, bloqueio e revalidação de direitos. Fluxos integral e progressivo preservados. |
| D03 | DEV | [#221](https://github.com/delmacy/hana-media-system/pull/221), [#224](https://github.com/delmacy/hana-media-system/pull/224) | Tickets de vídeo e legenda, preferência de som, limite de sessões, recarregamento autorizado e retomada por conta. Uma faixa de áudio. |
| D04 | DEV | [#218](https://github.com/delmacy/hana-media-system/pull/218) | Restauração em destinos novos, revisão divergente, repetição do evento e conferência de ausência de concessão indevida. |
| E01 | DEV | [#220](https://github.com/delmacy/hana-media-system/pull/220), [#224](https://github.com/delmacy/hana-media-system/pull/224) | Interface de contratação, confirmação assinada simulada, acesso, celular, retomada e expiração. Teclado e layout cobertos pela suíte de navegador. |
| E02 | Parcial | [#220](https://github.com/delmacy/hana-media-system/pull/220) | Pendência, recusa, aprovação, pedidos de alteração, revisão financeira e deduplicação. Regras de continuidade, cancelamento, reativação, devolução e contestação aguardam produto e financeiro. |
| E03 | DEV | [#217](https://github.com/delmacy/hana-media-system/pull/217), [#220](https://github.com/delmacy/hana-media-system/pull/220), [#223](https://github.com/delmacy/hana-media-system/pull/223) | Protocolo auditado na ficha, diagnóstico limitado por permissão e pendências de curadoria. Sem alterar fatos financeiros. |
| E04 | DEV | [#218](https://github.com/delmacy/hana-media-system/pull/218), [#219](https://github.com/delmacy/hana-media-system/pull/219), [#221](https://github.com/delmacy/hana-media-system/pull/221), [#224](https://github.com/delmacy/hana-media-system/pull/224) | Migração, reversão de transação, perda de dependência, retomada e carga SQL inicial. As metas reais precisam ser medidas em H02. |
| F01 | Parcial | [#223](https://github.com/delmacy/hana-media-system/pull/223), [#224](https://github.com/delmacy/hana-media-system/pull/224) | Regressão e manifesto dos arquivos compilados. Fechar C01 e E02 e definir o registro de imagens para a candidata de homologação. |
| F02 | DEV | [#223](https://github.com/delmacy/hana-media-system/pull/223) | Modelo inerte, referências de segredos por função, callbacks, revisão estática, critérios de parada e limpeza. |
| G01 | Externo | [#211](https://github.com/delmacy/hana-media-system/pull/211), [#223](https://github.com/delmacy/hana-media-system/pull/223) | HANA — Testes, clipes autorizados e chave de biblioteca exclusiva. |
| G02 | Externo | [#223](https://github.com/delmacy/hana-media-system/pull/223) | Conta WhatsApp oficial, modelo aprovado e destinatários permitidos. |
| G03 | Externo | [#223](https://github.com/delmacy/hana-media-system/pull/223) | Bot e Mini App de teste, vínculo e dispositivos autorizados. |
| G04 | Externo | [#220](https://github.com/delmacy/hana-media-system/pull/220), [#223](https://github.com/delmacy/hana-media-system/pull/223) | Sandbox já alinhado no notebook. Falta evidência de pedido HANA com webhook HTTPS e pagamento de teste consultado pelo servidor. |
| G05 | Externo | [#223](https://github.com/delmacy/hana-media-system/pull/223) | Confirmar licença e atribuição e permitir consulta oficial ao TVmaze. |
| H01 | Externo | [#223](https://github.com/delmacy/hana-media-system/pull/223) | Jornada web e canais com os serviços homologados e uma mídia de teste. |
| H02 | Externo | [#223](https://github.com/delmacy/hana-media-system/pull/223) | Ensaiar custo, capacidade, recuperação e reversão no servidor de homologação. |
| P01 | Externo | [#223](https://github.com/delmacy/hana-media-system/pull/223) | Piloto e Mercado Pago de produção ficam sujeitos aos aceites e à autorização explícita. |

## Decisões para liberar o próximo ciclo

| Responsável | Decisão e efeito |
| --- | --- |
| Produto e segurança · C01 | Definir como confirmar a posse do novo número, quando retirar o anterior e qual prova aceitar sem e-mail. A recuperação simulada encerra sessões anteriores, mas não muda o telefone. |
| Produto e financeiro · E02 | A compra avulsa de um mês foi a base de ensaio. Definir se a renovação será manual ou recorrente, quando começa o próximo período, o efeito do cancelamento e como tratar reativação, reembolso parcial, total e contestação. Hoje a exceção pede revisão. |
| Infraestrutura e segurança · F01 | Escolher registro de imagens, zona de homologação, cofre e responsáveis. Validar a candidata em ambiente isolado e registrar os digests antes de qualquer promoção. |
| Responsáveis pelos provedores · G01 a G05 | Disponibilizar recursos de teste autorizados e permitir cada conexão individualmente. A preferência aberta no notebook confirma conectividade do sandbox. A verificação ponta a ponta de G04 exige um pedido HANA e o callback acessível. |
