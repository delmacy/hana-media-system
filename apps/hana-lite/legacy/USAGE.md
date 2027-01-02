# Webnovelas no HANA Lite

Publique no canal configurado um vídeo com esta legenda, uma informação por linha.

```text
#hana jardim-secreto 1
Jardim Secreto
Dois vizinhos descobrem que dividem o mesmo jardim.
Gêneros: Romance, Comédia
```

Para uma obra de vídeo único, use apenas `#hana` na primeira linha e informe o título na segunda. O identificador vem do título. Para séries, mantenha o identificador e incremente o número final. Uma republicação com a mesma combinação substitui a versão listada pela mais recente.

O texto após o título entra na descrição. Gêneros são opcionais. Na ausência dessa linha, a classificação usa termos do título e da descrição. Para revisar a ficha, edite a legenda original. A remoção da marca em uma edição retira a mensagem do catálogo. O Telegram não envia ao bot as exclusões comuns de posts do canal. Remova a marca antes de apagar a mensagem.

Use a capa nativa ou publique o vídeo em resposta à foto da capa. O servidor ajusta o JPEG a 360 × 480, mantendo as proporções. Sem essas imagens, usa a miniatura disponível. Uma imagem de curadoria tem prioridade. O bot não lê o arquivo de vídeo para extrair arte incorporada.

A tela consulta o catálogo a cada 30 segundos enquanto está visível e a ficha está fechada. Não há necessidade de publicar o site novamente. O carregamento da página não conta como acesso. Abrir um capítulo registra até uma abertura por obra, navegador e dia de Brasília. O identificador muda diariamente. Em alta usa sete dias e Mais populares usa trinta. Sem acessos no intervalo, a vitrine indica a média diária ou as visualizações registradas na coleta de origem. Não são reproduções confirmadas.

As tabelas e funções requerem as migrações da pasta supabase. Use o canal configurado em HANA_CHANNEL_ID, o token em HANA_BOT_TOKEN e o hash em HANA_WEBHOOK_SHA256. A rota pública de métricas deve aceitar apenas a origem da vitrine. O webhook precisa de channel_post e edited_channel_post e da chave de verificação. Nunca publique credenciais no HTML.
