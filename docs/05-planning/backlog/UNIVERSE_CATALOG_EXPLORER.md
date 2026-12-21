# ADM-CATALOG-003 — Acervo por universo em uma única tela

Base: `7c0b0afe8ff60b8318306478eaf9d27b9d9b4115`.
Solicitação do proprietário: substituir a navegação administrativa fragmentada por
uma página com árvore explorer de todas as obras do universo e ferramentas contextuais.
Referências: ADR-DATA-001, ADM-CATALOG-002, TPL-002, BLK-109, BLK-111.

## Escopo e comportamento

A administração persistente passa a ter um cabeçalho simples, seletor de universo,
criação de universo/obra, filtro de obras carregadas e árvore do acervo. A obra
selecionada expande temporadas, episódios e categorias de mídia na mesma árvore;
seus dados e as ferramentas ficam no painel ao lado. Só uma obra é expandida por
vez; trocar a seleção não navega para outra página nem apaga a árvore do universo.
O URL guarda universo e obra selecionados para recarga e links diretos. Rotas antigas
de ficha continuam aceitas. O menu administrativo demonstrativo fica explicitamente
na prévia anterior, em uma seção secundária recolhida.

A coleção Sem universo preserva obras existentes que ainda não têm associação.
Uma obra pode participar de mais de um universo, sem duplicar sua ficha ou arquivos.
Criar uma obra no universo selecionado registra a obra e então seu vínculo. Como
não há transação distribuída, uma falha no vínculo mostra explicitamente a obra
salva em Sem universo e permite tentar o vínculo novamente. Não há exclusão ou
transferência implícita de associações anteriores.

A lista é paginada por UUID, 50 obras por página, dentro do universo no servidor.
O contador indica quantas estão carregadas; Carregar mais mantém a seleção.
O filtro textual se aplica às obras carregadas. Detalhes de temporadas, episódios
e mídias são buscados para a obra selecionada. Edições pendentes bloqueiam a troca
de universo/obra até salvar ou cancelar. O painel móvel fica abaixo da árvore,
com rolagem da árvore e foco visual na ferramenta selecionada.

## Contratos e autoridade

- `GET /api/v1/admin/catalog?universe=<uuid|unassigned>&cursor=<uuid>` retorna
  a página de obras, universos/contagens e suas associações.
- `POST /api/v1/admin/catalog/universes` recebe id, name e reason. Cria universo
  privado, sem produto comercial nem publicação de mídia.
- `POST /api/v1/admin/catalog/works/:id/universes` recebe universeId e reason.
  Um vínculo já ativo é idempotente; obras ou universos inexistentes são rejeitados.
- Todos esses caminhos passam pela mesma sessão administrativa e concessão SQL
  catalog_editor da ficha persistente; o BFF continua validando Origin.

Reutiliza `authorUniverse` e `authorWorkUniverse`, auditoria e outbox SQL existentes;
universos e elegibilidade pertencem ao PostgreSQL. Descrições continuam no Neo4j.
O projetor administrativo também repete eventos SQL pendentes para o grafo.
Nenhuma migration, dependência, lockfile, referência visual ou tolerância mudou.
Organização não concede direitos de conteúdo nem publica automaticamente.

## Aceite e validação

- Sem menu lateral de módulos no catálogo persistente.
- Universo → obra → temporada/episódio ou categoria/mídia na mesma tela.
- Criação e vínculo de universo persistem, com isolamento de listagem por universo.
- Sem universo contém somente obras sem associações ativas, mantendo acesso legado.
- Recarga/reinício da API mantém seleção por URL e dados persistidos.
- Edição e arquivo selecionado não se perdem por troca de contexto.
- Testes API ampliados para autorização, vínculo repetido, alvo inválido e filtro.
- Jornada de navegador ampliada para dois universos, árvore, proteção de edição,
  cadastro de mídia, reinício, mobile e bloqueio anônimo/CSRF.
- Regressões da prévia anterior e checks obrigatórios continuam ativos.
