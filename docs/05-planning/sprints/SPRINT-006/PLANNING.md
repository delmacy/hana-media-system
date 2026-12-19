# S006 · Reprodução autorizada de Doramas

Issue #145 · GOV-CONT-006 · WP-04-05 · GATE-04 · Base funcional 286daf4. Usar o SHA integrado mais recente para o despacho. A conta A com Single Pass ativo pode iniciar mídia sintética elegível. A conta B não consegue usar o direito de A.

| Nó | Depende de | Responsável e resultado | Min |
|---|---|---|---:|
| 00 | S005 e GATE-03 | PM e Guardião validam contratos, rotas existentes, direitos, DAG e pacotes com caminhos exatos | 30 |
| 01 | 00 | Contratos define pedido por episódio, resposta temporária e erros sem segredos | 25 |
| 02 | 01 | Dados relacionais verifica a conta, concessão, universo, publicação, direitos e ativo pronto no instante do servidor | 55 |
| 03 | 02 | Entitlements decide acesso e limita validade ao menor prazo aplicável | 45 |
| 04 | 03 | API liga sessão de consumidor e entrega protegida sintética, sem URL permanente | 55 |
| 05 | 04 | QA e segurança verificam HTTP, PostgreSQL descartável e isolamento no SHA candidato | 45 |
| 06 | 05 | Coordenador verifica CI, integração, painel e sucessora | 15 |

Reserva de 60 minutos para correções. Total máximo inicial de 330. Bloquear concessões ambíguas. Nunca aceitar conta, data ou direito do cliente. Testar sessão ausente, passe expirado no limite exato, revogação, outro universo, obra retirada, direitos vencidos, mídia indisponível, falha de banco, reuso por outra conta e ausência de segredo em logs. Demonstrar que A recebe acesso temporário, B é recusada e A perde acesso após expiração. Registrar CI, SHA e lacunas. Fora desta entrega ficam CDN real, checkout, UI, progresso e produção. Na conclusão, avaliar progresso por conta e iniciar a próxima fatia elegível.
