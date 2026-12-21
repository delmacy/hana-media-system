# HANA · Next.js e integração de identidade

FO-10 · CS-01/02 · ENT-IDN · ENT-ACC · PG-007/009/011/026 · SEC-008/009/010 · QA-001. Base web d06bf18 da PR #187. Referência funcional em [IDENTITY_AND_ACCESS](./IDENTITY_AND_ACCESS.md). Entrega da camada web e da fronteira HTTP de identidade. Preservar os demais contratos e o trabalho do ORCA.

## Decisão de frontend

A referência principal passa a ser o Next.js de apps/web. Evoluir componentes, rotas, contratos e testes primeiro ali. Pages permanece como laboratório de design e registro visual. Uma ideia aprovada no laboratório precisa de implementação e regressão em Next.js antes de ser considerada entregue. Nenhuma sincronização de HTML ou cópia de estado do protótipo pode autorizar uma ação.

## Ordem de integração e aceite

1. **Autenticação**. Navegador conversa somente com o Next.js da mesma origem. Next chama NestJS por transporte privado autenticado. Reusar IdentityLoginService, limite PostgreSQL e desafio ligado a identidade verificada. Confirmação de uso único. Só oferecer canal configurado. No CI simular apenas a entrega, sem divulgar código em endpoint ou log.
2. **Sessões**. Cookie opaco protegido, validação de conta ativa, ociosidade e prazo absoluto. Consultar sessão corrente e sessões do consumidor. Encerrar uma, outras ou todas com confirmação e revalidação. Rejeitar IDs alheios. Sem PII, tokens ou papéis no armazenamento do navegador.
3. **Permissões**. Aplicar política por operação no NestJS. Conta e sessão derivadas exclusivamente da credencial. Consumidor pode gerir as próprias sessões e biblioteca e consultar o próprio passe. Não conceder painel administrativo ou mídia pela autenticação. O painel persistente mantém seu canal administrativo independente, com concessão explícita de editor e sessão administrativa. O login de consumidor não concede esse acesso; MFA e homologação operacional continuam pendentes.
4. **Conta e biblioteca**. Usar os [contratos privados de biblioteca](ACCOUNT_LIBRARY.md) para preferências, lista, histórico e progresso por conta. Validar isolamento, conflitos entre aparelhos e saída.
5. **Catálogo e direitos**. Ligar destaques, curadoria e disponibilidade. Integrar passe, checkout e reconciliação. Confirmar pagamento exclusivamente no servidor. Autorizar cada episódio separadamente, com direitos, janela, limite simultâneo e recuperação.
6. **Administração e operação**. Aprovar fatores e matriz de recursos, exigir MFA e reautenticação nas operações críticas. Ligar ingestão, publicação, financeiro e suporte a comandos auditáveis. Preservar transferências autorizadas em andamento.
7. **Homologação**. Exercitar canal oficial e recuperação verificada em ambiente controlado, TLS, sessões simultâneas e navegador físico. Repetir testes negativos, revisão de segurança e validação de privacidade antes de produção.

## Escopo desta entrega

Itens 1 a 3 para consumidor web, com leitura do passe existente. Dados sintéticos, nenhum envio externo, nenhuma migração de schema, nenhuma integração automática na main. Os itens 4 a 7 têm dependências próprias e não devem ser declarados concluídos por um login bem-sucedido.

## Contrato operacional

- **Next.js** exige `HANA_WEB_ORIGIN` (origem pública exata), `HANA_IDENTITY_API_URL` (origem privada fixa da API) e `HANA_WEB_API_SECRET` (segredo aleatório de serviço em base64url sem padding, 43 a 128 caracteres). Configurar no servidor, nunca em variável NEXT_PUBLIC. Usar HTTPS. HTTP só é aceito para loopback. Preservar o Host público no proxy.
- **NestJS** exige o mesmo segredo e `DATABASE_URL`. O cliente não escolhe o endereço upstream. O controlador rejeita chamadas sem a credencial interna, cookies do navegador, origens e campos inesperados. A API de passe conserva o contrato Bearer anterior. O segredo de serviço não é a chave de proteção dos desafios.
- **Sessão** usa cookie __Host-hana, HttpOnly, Secure, SameSite=Lax, path raiz e sem Domain. O desafio temporário e o identificador opaco de contexto são cookies separados e estritos. A sessão do consumidor segue a política de 90 dias de inatividade e 180 dias de duração máxima. O navegador não recebe o token em JSON. Falha ao revogar não é apresentada como sucesso.
- **Canal**. O bootstrap comum não conecta um remetente externo. Sem canal disponível, o login avisa o usuário. A integração de teste injeta um canal privado em createApi, com limite separado de solicitação e verificação. Validade de cinco minutos, seis dígitos, cinco tentativas e intervalo de um minuto são parâmetros de teste. A produção depende de aprovação dos limites, proteção por origem na borda, remetente oficial e template autorizados. O campo de telefone não é prova de identidade do Telegram.
- **Permissões**. A API aceita conta ativa e sessão de consumidor não revogada dentro do prazo. Cada operação exige a permissão correspondente. Listagem e revogação usam o titular autenticado e o tipo de sessão. Encerrar todas as sessões de cliente preserva sessões administrativas. A tela lista sessões de navegador, sem inventar identificação física de dispositivos.
- **Prévia**. Em desenvolvimento, definir a origem da API de identidade desativa os dados de demonstração do Cinema e a rota editorial local. A autenticação integrada não lê o estado da prévia. As operações comerciais e a entrega de mídia dependem de contratos próprios.

## Verificação

O job de aplicação roda o pacote standalone e o NestJS com PostgreSQL descartável. O script `scripts/check-web-identity.mjs` só aceita ambiente de teste e banco hana_test em loopback. O simulador captura a mensagem em memória, sem endpoint de consulta de código. O teste usa Chromium e contextos independentes para verificar retorno interno, código errado, reuso, reenvio, cookies, CSRF, sessão ociosa, autorização por titular, consulta do passe e logout. Cobrir mudanças de política com testes positivos e negativos. Preservar as duas suítes de navegação e o build isolado.
