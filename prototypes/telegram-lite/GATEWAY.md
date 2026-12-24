# Importação na nuvem · HANA Lite

O painel fica em [Admin](https://delmacy.github.io/hana-media-system/lite/admin/). Os capítulos ficam no [catálogo](https://delmacy.github.io/hana-media-system/lite/). A função hana-gateway é separada da função de leitura hana-lite. O painel envia à fila depois da revisão. Não é necessário ativar o webhook de entrada para publicar por este painel.

## Configuração

Em [Edge Function Secrets](https://supabase.com/dashboard/project/djwpiyqkptssmosgftmk/functions/secrets) defina os valores abaixo. Não cole chaves em mensagens ou no código do frontend.

- HANA_ADMIN_KEY — senha aleatória exclusiva com 32 caracteres ou mais. Use apenas no campo de acesso administrativo. Não use chaves de serviço do Supabase.
- HANA_BOT_TOKEN — token do @HanaMedia_bot no BotFather. Adicione o bot como administrador no canal de destino com a permissão Publicar mensagens.
- HANA_SOURCES — lista separada por vírgulas de domínios exatos confiáveis (sem https://, sem caminhos), incluindo o CDN, ou canais de origem no formato @username ou -100 seguido do ID. Use somente fontes externas autorizadas. Exemplo de teste de metadados: peach.blender.org e a página https://peach.blender.org/about/ . O domínio da página não habilita o de um arquivo hospedado em outro servidor.
- HANA_CHANNEL_ID — ID do destino para novas implantações. O piloto já tem o destino de teste configurado. Use o mesmo ID em ambas as funções e um projeto separado se mudar o canal.

## Fluxo

1. Entre com a chave do painel. Informe a página. Buscar dados procura títulos, descrição e URLs MP4 em HTML estático, Open Graph e JSON-LD. Não executa scripts de players. HTTP sem TLS, fragmentos, parâmetros e redirecionamentos são recusados.
2. Revise os dados em português. A lista encontrada pode conter trailers ou versões alternativas. Edite a ordem dos capítulos, um endereço por linha, até 100 por lote. Use o mesmo código para uma série e numeração contínua.
3. Confirme a licença, a permissão de republicação e os créditos. Para envio por URL o servidor precisa responder a HEAD, indicar video/mp4 e tamanho até 20.000.000 bytes. Para mensagens Telegram o bot encaminha a publicação original com sua atribuição e legenda, sem adicionar os créditos do formulário. Confira se a mensagem já contém os créditos exigidos e se é um vídeo antes de enviar. O encaminhamento de mensagens protegidas não é suportado. Não há leitura em massa de histórico.
4. Envie o lote. O banco seleciona um item por minuto. A tela pode ser fechada depois da confirmação de inclusão. Revise a fila se o estado indicar Conferir no canal. Não tente reenviar sem verificar. Em caso de falha confirmada, corrija a origem e reenvie apenas o capítulo que falhou.
5. A página pública inclui título, sinopse, tags, numeração e links dos capítulos publicados. O Telegram controla o acesso às mensagens. Não inclua segredos ou dados pessoais nos campos públicos. As tags automáticas são calculadas por palavras-chave no cadastro e recalculadas às segundas 06:00 UTC. Para mudar os critérios, atualize hana_internal.classify por migração. A revisão não consulta outras fontes nem analisa o vídeo.

## Manutenção

O banco do piloto já foi migrado. Em um projeto novo, ajuste a URL da função no agendamento, aplique as migrações em ordem e publique ambas as funções com autenticação própria. A operação /run consome um bilhete de uso único do agendador. Acesse /preview, /list e /enqueue apenas via POST com x-hana-admin. A leitura /catalog não requer login. Para os testes locais, em supabase/functions/hana-gateway instale cheerio@1.0.0 e rode node test.mjs. As chamadas de publicação nos testes usam um simulador.
