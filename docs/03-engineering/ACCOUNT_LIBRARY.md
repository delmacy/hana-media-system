# Meu HANA · biblioteca e continuidade por conta

FO-09, FO-10, FO-12, PG-001/003/004/006/021, ENT-ENG-001/002 e QA-001. Base 02f5921 da PR #188. A [arquitetura de mídia](MEDIA_ARCHITECTURE.md) e o [contrato de identidade](WEB_IDENTITY.md) regem a integração. A PR #109 é uma referência para a escrita condicional e os testes de concorrência. Não importar suas migrações antigas nem seus componentes comerciais.

## Execução e aceite

1. PostgreSQL recebe a migração aditiva 19. Separar favorito, posição por episódio, revisão da obra e preferências da conta. Testar atualização desde a v18, banco novo e reaplicação. Não executar migrações em produção.
2. NestJS deriva o titular pela sessão autenticada. Permitir listar, salvar e retirar favoritos, consultar e apagar histórico por obra, alterar legendas, reprodução automática e velocidade. Validar campos e controlar versões. Nunca usar o favorito como autorização de reprodução.
3. Registrar o ponto em milissegundos a cada 15 segundos de reprodução e ao pausar, concluir um salto, sair ou terminar. Exigir reserva válida vinculada à sessão e mídia ativa com duração conhecida. O servidor determina o horário e a duração. A conclusão exige o fim do vídeo. A saída da página é uma tentativa adicional, sem garantia de entrega.
4. A revisão da obra evita que um aparelho atrasado substitua outro episódio ou desfaça uma remoção. Repetir o último evento não duplica progresso. Permitir retrocesso intencional e recomeço. Conflitos exigem recarregar o estado atual. Preferências usam revisão independente.
5. Next.js reutiliza cartões, ficha, player e controles. Oferecer Minha lista, Histórico, Continuar e Concluídos, paginação e confirmação antes da remoção. Resolver títulos pelo catálogo, sem copiar metadados para a identidade. Na conta integrada, nunca recorrer aos dados locais de demonstração.
6. Verificar no CI com dois navegadores da mesma conta e um titular diferente, inclusive acesso revogado, troca de episódio, expiração, preferência persistida, limpeza e concorrência. Manter os testes anteriores de identidade, catálogo, Cinema, infraestrutura e build.

## Limites de ativação

A reserva e a entrega do vídeo são dependências da reprodução. O teste usa mídia sintética. Nenhum fluxo da biblioteca emite direitos, concede passe, simula um operador em produção ou envia vídeo através do Next.js. A ativação pública depende do canal de login, emissão de reservas e entrega autorizada homologados.
