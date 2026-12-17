# Plano de verificação · Sprint 003

[Entrega #120](https://github.com/delmacy/hana-media-system/issues/120) · [Marco Sprint 003](https://github.com/delmacy/hana-media-system/milestone/3) · [Painel](https://github.com/users/delmacy/projects/9/views/4)

Nenhum teste de produto foi executado nesta fase. O aceite requer links de CI, SHA da PR e da main, testes realmente executados e identificação de omissões. PostgreSQL descartável e dados sintéticos. Os checks dos documentos de planejamento não validam o produto.

| Tarefa | Prova necessária | Estado |
|---|---|---|
| S3-01 | Testar banco vazio, atualização da v15, reaplicação e rollback em banco descartável. Disputar a mesma chave com duas conexões. Obter uma linha pendente e um único ID. Rejeitar conflito sem sobrescrever o registro. | Pendente |
| S3-02 | Recusar origem inválida, assinatura adulterada, recurso trocado e termos conflitantes. Repetir o mesmo pedido usando uma instância nova do simulador a partir de dados confiáveis. Nenhum acesso a provedor real. | Pendente |
| S3-03 | Exercitar o serviço com PostgreSQL. Evento inválido ou pedido desconhecido não grava evento nem altera a intenção. Duplicatas válidas retornam o mesmo ID. Uma falha de gravação não gera confirmação. Sem assinatura comercial ou direito de acesso. Incluir o cenário de reinício e as entregas simultâneas em apps/api/src/payment-inbox.test.ts, descoberto pelo npm test do workspace após compilação. | Pendente |
| S3-04 | Conferir nos testes do workspace da API o reenvio simultâneo e após reinício, troca de pedido ou recurso, valor, moeda e assinatura inválidos. Exigir uma linha pendente, intenção preservada e nenhuma cobrança, assinatura comercial ou concessão. Ausência de evidência reprova o aceite. | Pendente |

O Guardião e o QA devem recusar evidência sem execução dos casos relevantes. Não registrar dados reais ou tokens.
