# Meu HANA · biblioteca e continuidade por conta

FO-09, FO-10, FO-12, PG-001/003/004/006/021, ENT-ENG-001/002 e QA-001. Base 02f5921 da PR #188. A [arquitetura de mídia](MEDIA_ARCHITECTURE.md) e o [contrato de identidade](WEB_IDENTITY.md) regem a integração. A PR #109 é uma referência para a escrita condicional e os testes de concorrência. Não importar suas migrações antigas nem seus componentes comerciais.

## Execução e aceite

1. PostgreSQL recebe a migração aditiva 20. Separar favorito, posição por episódio, revisão da obra e preferências da conta. Testar atualização desde a v19, banco novo e reaplicação. Não executar migrações em produção.
2. NestJS deriva o titular pela sessão autenticada. Permitir listar, salvar e retirar favoritos, consultar e apagar histórico por obra, alterar legendas, reprodução automática e velocidade. Validar campos e controlar versões. Nunca usar o favorito como autorização de reprodução.
3. Registrar o ponto em milissegundos a cada 15 segundos de reprodução e ao pausar, concluir um salto, sair ou terminar. Exigir reserva válida vinculada à sessão e mídia ativa com duração conhecida. O servidor determina o horário e a duração. A conclusão exige o fim do vídeo. A saída da página é uma tentativa adicional, sem garantia de entrega.
4. A revisão da obra evita que um aparelho atrasado substitua outro episódio ou desfaça uma remoção. Repetir o último evento não duplica progresso. Permitir retrocesso intencional e recomeço. Conflitos exigem recarregar o estado atual. Preferências usam revisão independente.
5. Next.js reutiliza cartões, ficha, player e controles. Oferecer Minha lista, Histórico, Continuar e Concluídos, paginação e confirmação antes da remoção. Resolver títulos pelo catálogo, sem copiar metadados para a identidade. Na conta integrada, nunca recorrer aos dados locais de demonstração.
6. Verificar no CI com dois navegadores da mesma conta e um titular diferente, inclusive acesso revogado, troca de episódio, expiração, preferência persistida, limpeza e concorrência. Manter os testes anteriores de identidade, catálogo, Cinema, infraestrutura e build.

## Limites de ativação

A reserva e a entrega do vídeo são dependências da reprodução. O teste usa mídia sintética. Nenhum fluxo da biblioteca emite direitos, concede passe, simula um operador em produção ou envia vídeo através do Next.js. A ativação pública depende do canal de login, emissão de reservas e entrega autorizada homologados.

## Contrato do consumidor

O navegador usa POST em `/api/library/{ação}`, na mesma origem, com JSON, cookie de sessão e `X-Hana-Request: 1`. O servidor Next.js chama POST em `/api/v1/web-identity/{ação}` no NestJS. Ambos limitam os campos e o NestJS resolve o titular pela sessão. A biblioteca pertence à conta inteira. Os dados fictícios do protótipo ficam fora deste fluxo.

| Ação | Corpo | Comportamento |
| --- | --- | --- |
| library | mode, cursor | saved, history, continue ou finished. Começar com cursor vazio e usar next até null. Até 12 obras por página. |
| workstate | workId | Favorito, revisão da obra e posições por episódio em ordem de atividade. |
| favorite | workId, saved | Define o estado desejado. Repetir a solicitação mantém a ordem do favorito. |
| forget | workId, revision | Remove as posições de todos os episódios da obra e mantém o favorito. Preserva a revisão para rejeitar gravações antigas. |
| preferences | objeto vazio | Retorna os valores da conta. Inicialmente legendas e próximo automático ligados, velocidade 1×. |
| settings | autoplay, captions, speed, revision | Aceita 0,5×, 0,75×, 1×, 1,25×, 1,5× e 2×. Legendas dependem de faixa disponível no vídeo. |
| resume | workId, episodeId | Confere a reserva e a entrega, devolve posição, duração, validade, revisão e origem de reprodução. Episódio concluído recomeça em zero. |
| checkpoint | workId, episodeId, positionMs, completed, revision, eventId, sequence | Valida a duração, serializa por conta e obra e retorna a nova revisão. Reenvio idêntico do último evento é idempotente. |

O histórico apresenta o último episódio por obra. Continuar e Concluídos usam o estado desse episódio. A ficha conserva as demais posições. Abrir uma ficha ou restaurar uma posição sem assistir não muda a ordem. O player envia uma gravação por vez, agrupa saltos e tenta reenviar uma vez em falha de transporte ou erro do servidor. Se a revisão estiver desatualizada (409), pausa e oferece recarregar. A sessão inválida (401) exige novo acesso. A falta de reserva válida (403) impede salvar progresso. Falha de entrega impede reprodução. Favoritos e preferências continuam independentes da autorização de mídia.

## Operação e regressão

- Aplicar a migração 20 antes do novo servidor. Preservar o esquema e os dados ao recuar a aplicação. Reservas antigas sem vínculo de sessão exigem nova autorização. Não apagar nem recriar a biblioteca para reverter código.
- Manter o ambiente de [identidade](WEB_IDENTITY.md). Para resolver títulos configurar HANA_CATALOG_URL, HANA_CATALOG_SCOPE, HANA_CATALOG_TERRITORY e HANA_CATALOG_CHANNEL. Obras indisponíveis ainda permitem remoção. A origem HANA_MEDIA_ORIGIN deve coincidir com a URL fornecida pelo adaptador de entrega do servidor. Usar HTTPS fora do teste local. A configuração da origem por si só não emite uma URL.
- No CI usar PostgreSQL descartável, Next.js compilado, NestJS e Chromium. O teste de identidade executa também scripts/check-account-library.mjs. O ambiente simula canal, pagamento, catálogo e mídia. Verificar recusa sem passe, autorização por sessão, duas sessões da mesma conta, titular diferente, posição restaurada, retrocesso, conflito, conclusão e remoção independente. O teste de banco cobre a concorrência, paginação e migração. O teste de componentes controla o relógio para validar o intervalo e a saída.
- Antes de abrir ao público, homologar o canal de login e os adaptadores reais de autorização e entrega. Repetir a jornada com a mídia autorizada em aparelhos físicos e verificar as faixas de legenda. Em fechamento abrupto ou sem rede, a retomada parte da última gravação aceita.
