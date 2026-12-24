Veja [Importação na nuvem](GATEWAY.md) para publicar pelo painel sem computador ligado. As instruções abaixo são opcionais para a entrada direta pelo canal.

# HANA Lite · Canal de teste

O catálogo expõe publicamente o título, o código da obra, o número do capítulo e o link interno da mensagem marcada. O Telegram controla a reprodução no canal privado. Este protótipo não copia vídeos, não gera convites e não processa pagamentos.

## Ativação local no piloto

O piloto já tem banco e função. No Windows configurado, execute `%LOCALAPPDATA%\\HANA-Lite\\Ativar.cmd` através de Win + R após adicionar o bot ao canal. A chave do webhook fica protegida pelo Windows no perfil local. O token do bot é solicitado na janela local e usado apenas para chamadas à API do Telegram.

O deploy do piloto usa o identificador do canal e a impressão SHA-256 da chave configurados durante a implantação. Para reimplantar a partir deste diretório, defina HANA_CHANNEL_ID e HANA_WEBHOOK_SHA256 nos segredos da função antes do deploy. Uma nova chave exige registrar novamente o webhook. Não substitua um webhook ativo sem confirmar quem o utiliza.

## Configuração de um projeto novo

1. No Telegram Desktop abra **teste_channel → Gerenciar canal → Administradores → Adicionar administrador**. Selecione **@HanaMedia_bot**. Mantenha apenas os privilégios mínimos. Não é necessário autorizar convites, exclusão de mensagens ou alterações do canal.
2. Para um canal privado com link de mensagem `https://t.me/c/1234567890/45`, use `-1001234567890` como HANA_CHANNEL_ID. Não use o link de convite. O receptor só processa um canal por vez.
3. Em um projeto Supabase de teste, aplique o SQL de `supabase/migrations` uma vez. Crie os segredos HANA_CHANNEL_ID e HANA_WEBHOOK_SECRET no painel de Edge Functions. Gere o segundo com um gerenciador de senhas (64 caracteres alfanuméricos). Nunca coloque segredos no GitHub, no navegador do Mini App ou no chat.
4. Com a CLI Supabase autenticada, a partir desta pasta, execute `supabase functions deploy hana-lite --project-ref SEU_PROJETO --no-verify-jwt`. O GET é público e o POST exige o segredo Telegram. Confirme que `https://SEU_PROJETO.supabase.co/functions/v1/hana-lite/catalog` retorna uma lista JSON.
5. No terminal local PowerShell com Node 22+, execute o bloco abaixo. Use o token do BotFather e o mesmo segredo do passo 3. O script recusa substituir um webhook existente. Verifique antes que nenhum outro serviço esteja consumindo getUpdates do bot. Não registre o token em arquivos.

```powershell
$env:HANA_ENDPOINT = Read-Host 'URL da funcao terminando em /functions/v1/hana-lite'
try {
  $env:HANA_BOT_TOKEN = [Net.NetworkCredential]::new('', (Read-Host 'Token do bot' -AsSecureString)).Password
  $env:HANA_WEBHOOK_SECRET = [Net.NetworkCredential]::new('', (Read-Host 'Segredo do webhook' -AsSecureString)).Password
  node register.mjs
} finally {
  Remove-Item Env:HANA_BOT_TOKEN, Env:HANA_WEBHOOK_SECRET -ErrorAction SilentlyContinue
}
```

6. Publique um **vídeo de teste autorizado** no canal. Uma mensagem por capítulo. Use a legenda de duas linhas abaixo. Confira o registro em /catalog e só então configure a constante `catalogEndpoint` de `prototypes/hana/lite/webnovelas/index.html` com a URL pública terminada em /catalog. Publique a alteração na branch do laboratório. A entrada /lite/ usa o mesmo arquivo. Os exemplos dão lugar ao catálogo quando a API traz o primeiro capítulo.

```text
#hana casamento 01
Casamento por Contrato
```

Mantenha o mesmo código e mude 01 para 02 no capítulo seguinte. Use códigos únicos, sem espaços e sem acentos. O capítulo mais recentemente publicado prevalece em caso de repetição. Para retirar um capítulo, edite a legenda removendo a marcação antes de apagar a mensagem. Exclusões diretas podem exigir remover a linha no banco. Publicações antigas não são importadas em lote. O catálogo consulta a API na abertura, ao voltar à página e a cada 30 segundos com a tela visível e a ficha fechada. A primeira versão usa capas tipográficas e ordena por publicação.

Execute `node test.mjs` para testar o processamento das legendas sem credenciais.
