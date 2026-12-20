# HANA · Execução da auditoria do MVP

Base [PR 190](https://github.com/delmacy/hana-media-system/pull/190) em 1feb7c0e. Next.js é a referência. [Escopo](../01-product/MVP_SCOPE.md), [telas](../02-design/NEXT_CINEMA.md), [identidade](../03-engineering/IDENTITY_AND_ACCESS.md), [biblioteca](../03-engineering/ACCOUNT_LIBRARY.md) e [estratégia de testes](TESTING_STRATEGY.md). A aprovação cobre desenvolvimento, testes e correções. Este plano explicita o trabalho até a homologação. Um item só está concluído com a evidência correspondente.

## Ordem de execução

Cada etapa depende dos contratos das anteriores. Casos independentes podem ser preparados durante a validação. Preservar a demonstração isolada e os testes da interface clássica. Pagamentos, envio de mensagens, mídia e operações com clientes reais ficam fora dos testes. Usar fixtures descartáveis. Não publicar a aplicação nem aplicar migrações de produção nesta entrega.

### 01 · P0 · Estabilização · Frontend e QA

- **01A** Corrigir a ordem de lançamento por episódio. Aplicar o calendário antes da filtragem por mídia e preservar o número do episódio. Recusar intervalos inválidos. Falha em E1 não pode antecipar E2. Confirmar limites inicial e final e transição entre temporadas.
- **01B** Detectar edição concorrente entre abas. Serializar a gravação local, comparar revisão e preservar histórico. Exercitar duas abas, salvar em uma e rejeitar o estado anterior na outra. O servidor deve repetir a verificação na integração.
- **01C** Resolver nome amigável e identificador estável, com e sem pesquisa. Evitar retorno a endereços externos ou administrativos. Testar acentos, ponto, conflito de identificadores e página inexistente. Mapa e ajuda só devem oferecer serviços disponíveis.
- **01D** Mostrar o mesmo progresso na ficha, no player e na biblioteca. Isolar anotações na troca de conta. Evitar doze leituras de ficha por página. Falha de catálogo não apaga favoritos. Verificar retomada, repetição e encerramento de sessão.
- **01E** Consumir curadoria na Home e no catálogo, com manifestação clara de indisponibilidade, sem dados fictícios na aplicação integrada. Cobrir servidor compilado com catálogo preenchido e vazio.

### 02 · P0 · Identidade de operador · API e banco

- Manter o login do consumidor independente. Vincular a conta ativa à sessão administrativa, prova de MFA do provedor homologado, validade máxima de oito horas e revogação. Exigir nova autenticação para operações críticas.
- Aplicar permissões no servidor por ação e escopo. Proprietário governa, editor cadastra, curador publica, mídia processa, atendimento consulta o cliente e financeiro concilia. Nenhum privilégio implícito pelo passe. Conceder somente permissões explicitamente atribuídas.
- Registrar autor, motivo, alvo, versão, data e resultado. Transação única para alteração e registro no mesmo banco. Testar consumidor, operador revogado, falta de MFA, escopo incorreto, sessão expirada, repetição, falha de gravação e conflito. Manter o acesso fechado sem o provedor.

### 03 · P0 · Acervo e ficha · BO-02/03 · Catálogo e frontend

- Cadastrar obra, temporada e episódio com ID permanente. Grafo para metadados e vínculos. PostgreSQL para direitos, mídia, publicação e auditoria. Sincronizar por evento idempotente e reconciliar projeções. Preservar a ficha sem mídia quando autorizada.
- Títulos alternativos, origem, idioma, país, formato, classificação, sinopse, elenco, créditos, imagens e licenças. Importação TVMaze com correspondência por ID externo, revisão de divergências e atribuição. Não substituir edição humana silenciosamente.
- Separar estado editorial, produção original, mídia, licença, publicação e disponibilidade. Mostrar totais, lacunas, arquivos com erro, duplicidade, revisão e vencimentos. Paginar no servidor e oferecer busca e filtros compostos.
- Para lotes de metadados, categorias, exportação, suspensão, agendamento e reprocessamento, exibir impacto, confirmação, motivo e resultado por item. Testar homônimos, concorrência, repetição do lote, falha parcial, despublicação e retomada sem duplicar.

### 04 · P0 · Recursos · BO-04 · Mídia e operações

- Transferir arquivos individualmente ou em lote para o provedor autorizado. Conferir obra, temporada, número, tamanho, tipo, integridade, duplicidades e lacunas antes da confirmação. Preservar a associação até a revisão. Tratar imagem, legenda e vídeo separadamente.
- Persistir fila, progresso, tentativas, erro, versão do ativo e identificador do provedor. Pausar, retomar após reinício, reprocessar falha isolada e substituir sem retirar a versão válida antes da aprovação.
- Consultar órfãos, integridade, volume por provedor, indisponibilidades e falhas. Testar interrupção, duplicidade, falha de validação, autorização vencida, logout do operador e nova tentativa idempotente. Agendamento não substitui validação técnica.

### 05 · P0 · Catálogo e publicação · FO-02 e BO-05 · Curadoria

- Palco e prateleiras com ordem, escopo, vigência, categorias, gênero e país. Distinguir seleção manual, novidades, calendário, popularidade medida e conteúdo pessoal. Curadoria controla a posição das áreas pessoais e nunca seleciona o histórico de alguém.
- Rascunho, prévia móvel e desktop, confirmação, histórico de versões e restauração. Publicação integral, progressiva e por calendário. Manter ficha autorizada após retirada da mídia e reservar “Em breve” para estreias confirmadas.
- Testar troca de destaque refletida sem novo build, ordenação estável, expiração no limite, ausência de episódios, suspensão imediata e recuperação da versão anterior.

### 06 · P0 · Reprodução · FO-09/12 · API e player

- Resolver sessão, passe, episódio, território, direitos vigentes, publicação, mídia aprovada e limite simultâneo. Só então emitir a reserva e a entrega de curta duração. Revogar e renovar conforme política. Nenhuma URL de origem no catálogo.
- Controlar erro de rede, avanço automático, legenda disponível, posição em milissegundos, pausa, busca, troca de dispositivo e encerramento. Testar permissão expirada, conta diferente, vídeo substituído, perda de rede e autorização renovada. Homologar mídia autorizada em navegador e aparelho físico.

### 07 · P0 · Clientes · BO-08 · Atendimento e identidade

- Busca paginada por código, contato verificado, assinatura e transação, com dados minimizados. Filtrar status, acesso, vencimento, pagamento e atendimentos. Resumo por conta com identidades, passe, dispositivos, eventos de cobrança, solicitações e auditoria.
- Diagnosticar acesso sem revelar o histórico pessoal. Encerrar sessão específica ou todas com confirmação. Implementar atualização de perfil, vínculo de aparelho por desafio, abertura e resolução de chamados, exclusão com protocolo e revisão de documentos antes da publicação.
- Testar busca sem privilégio, escopo de operador, troca de conta, encerramento seletivo, chamado duplicado, privacidade e preservação das sessões administrativas.

### 08 · P0 · Comercial · BO-06/07 · Pagamentos

- Oferta Single Doramas versionada e demais grupos indisponíveis para compra. Preservar condições anteriores. Comparação, checkout idempotente, retorno, pendência, recusa, recuperação e cancelamento da renovação.
- Confirmar pelo evento verificado do provedor e conciliar valor, moeda, pedido e conta. A interface de retorno não libera acesso. Relacionar assinatura, passe, pagamento, taxa, estorno e divergência. Restringir intervenções por permissão e registrar justificativa.
- Testar evento duplicado ou fora de ordem, falha antes de commit, alteração de preço, suspensão, reativação e estorno. Homologar provedor em sandbox antes de cobranças.

### 09 · P1 · Operação · Backoffice

- Central de tarefas com contagem real e link filtrado para falhas, lacunas, licenças, estreias, divergências, chamados e órfãos. Mostrar período e última atualização. Diferenciar zero de dado indisponível.
- Auditoria consultável por operador, alvo e período. Verificar contagem versus lista, paginação, lote com falha parcial, histórico preservado e ocultação por permissão.

### 10 · P1 · Homologação · QA e infraestrutura

- Preservar lint, tipos, build, testes Node, componentes, Playwright clássico e Cinema, PostgreSQL, grafo, Compose, links e ações obrigatórias. Verificar conteúdo e efeitos persistidos além do código HTTP. Não substituir testes existentes por contagem de rotas.
- Executar com dados sintéticos o cenário completo de cadastro, metadados, temporada, ingestão, falha e recuperação, direitos, programação, Home, checkout verificado, reprodução, retomada e suporte. Repetir com acesso negado e expiração.
- Em staging medir tempos p50/p95/p99, taxa de erro, memória, conexões, consultas por página e filas com volume crescente e catálogo representativo. Verificar navegação por teclado, toque, redução de movimento, desktop, Android e iOS. Registrar aparelho, navegador, versão e evidência. Não inferir capacidade a partir de fixtures pequenas.
- Antes de promover, conferir cópia de segurança, restauração, migração limpa e incremental, compatibilidade de leitura e reversão por desativação da funcionalidade. Preservar registros e versões. Homologação e autorização de produção são marcos separados.
