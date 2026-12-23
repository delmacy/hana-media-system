# PLN-007 · Candidato e ensaio de homologação

## F01 · Integridade e reversão

Após a instalação e o build limpo, executar `node scripts/check-cinema-build.mjs` para preparar e verificar o standalone. Executar os testes no [workflow de validação estendida](../../.github/workflows/extended-validation.yml). Em ambiente de desenvolvimento, gerar o manifesto com `npm run --silent release:manifest -- --require-builds`. A saída é JSON. Sem a variável específica do workflow, o estado continua `not-run`.

O manifesto identifica commit, versão, ambiente, entradas de build e sete árvores compiladas. Em cada árvore, ordenar nomes por diretório e incorporar pares JSON de caminho relativo e SHA-256 do conteúdo, seguidos de quebra de linha LF. Arquivo de ambiente, link simbólico, entrada obrigatória vazia ou ausente interrompe a geração. Conferir o SHA com o da execução verde da main. O digest identifica os arquivos desta execução. A imagem OCI final e o registro ainda dependem da infraestrutura aprovada. Guardar separadamente os digests das imagens, a evidência de homologação e a autorização do responsável pela promoção.

Se a validação falhar, descartar o candidato. Na homologação, interromper novas vendas e publicações, preservar recibos e fila, retirar o tráfego da versão e repor os digests anteriores compatíveis. Se houver divergência de schema ou de estado, manter a leitura segura, seguir o [ensaio de recuperação](DISASTER_RECOVERY.md) em destinos novos e reconciliar antes de liberar escrita. Conferir migrações, pedido, unicidade de passe, licença, exibição e negações antes de reabrir. Nunca desfazer pagamento ou reduzir schema automaticamente.

## F02 · Contrato local sem rede

`npm run check:staging` valida o [modelo inerte](staging-plan.example.json) em domínio reservado. Para outra zona, gerar a estrutura com [stagingPlan](../../scripts/staging-plan.mjs) e conferir a cópia privada com `npm run check:staging -- caminho.json`. O prefixo staging e as referências vault são convenções deste ensaio. O plano não carrega .env, não configura infraestrutura e não atesta DNS, TLS, chaves ou a titularidade de uma zona. As referências devem ser substituídas no gerenciador de segredos durante a homologação autorizada. Nunca colocar valores no JSON.

| Responsável | Acesso mínimo | Verificação anterior à conexão |
| --- | --- | --- |
| Infraestrutura | DNS, TLS, rede e cofre de homologação separados. Bancos e volumes vazios | Web e admin em origens diferentes. Apenas as rotas públicas esperadas no proxy. API interna, portas de bancos, métricas e console privados. Mesmo contrato de origem e cookies da [identidade](IDENTIDADE_CANAIS.md) |
| Segurança | Segredos independentes para web, operador, desafio e provedores. Arquivo MFA somente leitura | Revogar acesso cruzado, negar credenciais de produção e bloquear tráfego de saída por padrão. Aprovar destino, quota, dados e prazo antes de cada teste |
| Operações | API e worker com permissões de aplicação em bases sintéticas. Migração e backup em papéis separados | Confirmar restauração isolada e fila recuperável. Manter simulações exclusivas de DEV desligadas. Parar diante de acesso sem direito, vazamento, cobrança real ou duplicação |
| Produto e financeiro | Oferta restrita a teste e vendedor sandbox, sem autorização para cobrança real | Validar condições do passe e política de bloqueio. Registrar divergências com UUID, estado, duração e resultado, sem tokens, telefone, e-mail ou dados de cartão |

## G01 a G05 · Ativar separadamente após autorização

| Módulo e responsável | Ensaio mínimo | Interrupção e limpeza |
| --- | --- | --- |
| G01 · Acervo | Operador com chave exclusiva de HANA — Testes. Uma coleção por obra com três clipes próprios, metadados, licença e expiração. Reindexar e conferir árvore e proteção da origem | Parar se biblioteca divergente, duplicação ou URL expirada aceita. Retirar clipes sintéticos, remover vínculos do ensaio e revogar a chave |
| G02 · Identidade | Conta WhatsApp oficial de teste, modelo de autenticação aprovado e lista fechada de destinatários. Verificar assinatura, atraso, reenvio, limites e abertura do site | Parar em destinatário inesperado ou recibo sem prova. Desativar envio, remover callback, invalidar desafios e rotacionar segredos |
| G03 · Identidade | Bot de teste, Mini App em /telegram, usuário sintético vinculado explicitamente. Testar prova, repetição e conflito | Parar se autenticar outra conta. Remover vínculo sintético, encerrar sessões e revogar token |
| G04 · Financeiro | Seguir o [roteiro do Mercado Pago](../03-engineering/MERCADO_PAGO_SANDBOX.md) com pedido autenticado, conta de teste e webhook HTTPS. Conferir vendedor, contexto, valor, moeda e efeito único. Registrar se exige login e se exibe Pix | Parar se sair do sandbox ou houver divergência. Desligar callback de teste e conciliar pendências sem apagar fatos financeiros |
| G05 · Catálogo | TVmaze com atribuição, limites e licença conferidos. Revisar ambiguidade e indisponibilidade sem perder edição | Parar se houver importação automática incerta. Retirar acesso, limpar cache de teste e manter a atribuição exigida |

H01 e H02 exigem a evidência de cada integração aplicável, a repetição da jornada conjunta e dos exercícios de reversão em homologação. P01 exige autorização específica de produção. Ver [plano e critérios](../05-planning/MVP_MODULAR_DEV.md).
