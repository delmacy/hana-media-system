# HANA · Next.js e integração de identidade

FO-10 · CS-01/02 · ENT-IDN · ENT-ACC · PG-007/009/011/026 · SEC-008/009/010 · QA-001. Base web d06bf18 da PR #187. Referência funcional em [IDENTITY_AND_ACCESS](./IDENTITY_AND_ACCESS.md). Entrega da camada web e da fronteira HTTP de identidade. Preservar os demais contratos e o trabalho do ORCA.

## Decisão de frontend

A referência principal passa a ser o Next.js de apps/web. Evoluir componentes, rotas, contratos e testes primeiro ali. Pages permanece como laboratório de design e registro visual. Uma ideia aprovada no laboratório precisa de implementação e regressão em Next.js antes de ser considerada entregue. Nenhuma sincronização de HTML ou cópia de estado do protótipo pode autorizar uma ação.

## Ordem de integração e aceite

1. **Autenticação**. Navegador conversa somente com o Next.js da mesma origem. Next chama NestJS por transporte privado autenticado. Reusar IdentityLoginService, limite PostgreSQL e desafio ligado a identidade verificada. Confirmação de uso único. Só oferecer canal configurado. No CI simular apenas a entrega, sem divulgar código em endpoint ou log.
2. **Sessões**. Cookie opaco protegido, validação de conta ativa, ociosidade e prazo absoluto. Consultar sessão corrente e sessões do consumidor. Encerrar uma, outras ou todas com confirmação e revalidação. Rejeitar IDs alheios. Sem PII, tokens ou papéis no armazenamento do navegador.
3. **Permissões**. Aplicar política por operação no NestJS. Conta e sessão derivadas exclusivamente da credencial. Consumidor pode gerir só as próprias sessões e consultar o próprio passe. Não conceder painel administrativo ou mídia pela autenticação. Admin continua fechado na aplicação integrada até MFA, papéis definitivos e auditoria homologados.
4. **Conta e biblioteca**. Passar preferências, lista, histórico e progresso local para contratos privados paginados por conta. Validar isolamento, conflitos entre aparelhos, saída e troca de perfil.
5. **Catálogo e direitos**. Ligar destaques, curadoria e disponibilidade. Integrar passe, checkout e reconciliação. Confirmar pagamento exclusivamente no servidor. Autorizar cada episódio separadamente, com direitos, janela, limite simultâneo e recuperação.
6. **Administração e operação**. Aprovar fatores e matriz de recursos, exigir MFA e reautenticação nas operações críticas. Ligar ingestão, publicação, financeiro e suporte a comandos auditáveis. Preservar transferências autorizadas em andamento.
7. **Homologação**. Exercitar canal oficial e recuperação verificada em ambiente controlado, TLS, sessões simultâneas e navegador físico. Repetir testes negativos, revisão de segurança e validação de privacidade antes de produção.

## Escopo desta entrega

Itens 1 a 3 para consumidor web, com leitura do passe existente. Dados sintéticos, nenhum envio externo, nenhuma migração de schema, nenhuma integração automática na main. Os itens 4 a 7 têm dependências próprias e não devem ser declarados concluídos por um login bem-sucedido.
