# HANA Down 1.0.0

Extensão independente para o Microsoft Edge. Usa a opção nativa de download do Telegram Web quando ela está disponível. Não altera extensões de terceiros. Não há conta HANA, cobrança ou limite diário de pedidos.

## Instalação local

1. Abra `edge://extensions` no Edge.
2. Ative **Modo de desenvolvedor** e selecione **Carregar sem compactação**.
3. Escolha a pasta que contém manifest.json. Se estiver usando o ZIP, extraia-o antes.
4. Recarregue a aba do Telegram Web A ou K. Fixe HANA Down na barra de ferramentas.

## Uso

Clique em **↓ HANA** sobre um vídeo disponível. A extensão tenta abrir o menu da mensagem e selecionar o comando nativo de download. Se o Telegram não oferecer essa ação, o pedido não começa. Mudanças no idioma, na estrutura da página ou nos eventos aceitos pelo Telegram podem afetar o botão.

Mantenha só uma transferência de vídeo do Telegram por vez. O HANA tenta identificar o próximo download de vídeo iniciado por web.telegram.org, inclusive endereços blob dessa origem. O navegador não informa com segurança qual mensagem originou o arquivo. Um download simultâneo em outra aba pode receber o nome errado. Se nada começar ou se cancelar pelo Telegram, clique em **Liberar fila** no painel antes de tentar de novo. O pedido pendente expira após duas horas. O progresso só fica disponível quando o Edge reconhece o download. O tempo inclui a preparação no Telegram.

Consulte a pasta Downloads/HANA do Edge. A configuração de perguntar onde salvar pode exigir confirmação. O botão **Mostrar** revela o arquivo. Limpar o histórico não apaga os vídeos. Os últimos 200 registros locais servem para alertas de repetição por mensagem, na mesma versão do Telegram Web. Arquivos com nomes iguais são numerados pelo Edge.

## Permissões e limites

O acesso às páginas fica restrito ao Telegram Web A e K. A permissão downloads permite ao Edge informar o nome e o estado dos downloads. O código só organiza vídeos correspondentes a pedidos do HANA. O histórico grava identificadores, título, volume, horário e estado no dispositivo. Não há servidor de autenticação, coleta de credenciais ou envio de dados ao catálogo. Não há permissões para X ou Twitter.

A extensão não contorna restrições de salvamento, não reconstitui vídeos protegidos e não faz upload. Não altera os limites, a velocidade nem o uso de cache do Telegram. Use para conteúdos que você pode baixar.

## Validação

Teste local com Playwright, Chromium e páginas simuladas, sem conta e sem conexão ao Telegram. O teste gera arquivos artificiais de 64 KiB, não episódios reproduzíveis. Abrange dois layouts, nomes, repetição, dez downloads, ausência da opção de download e bloqueio da interface. Para repetir em um ambiente de desenvolvimento com Node, Playwright e Chromium disponíveis, execute `node test/smoke.cjs`. A validação em uma sessão real do Edge requer que a extensão seja carregada no navegador.

Versão 1.1.0 — use + Fila para preparar um envio na ponte local. Confira a mensagem e o título, principalmente no Web K. Cole o link copiado pelo Telegram se necessário. A fila de publicação é separada do histórico de downloads.
