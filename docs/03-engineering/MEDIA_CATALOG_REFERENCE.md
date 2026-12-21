# Base de referência para o catálogo HANA

Pesquisa de documentação pública realizada em 21 de dezembro de 2026. Este texto
orienta o catálogo próprio e a prévia. Não descreve a arquitetura interna privada
de Netflix ou Amazon e não implanta um sistema persistente.

## Referências consultadas

| Fonte pública | Evidência útil | Aplicação no HANA |
|---|---|---|
| [Netflix, Catalog Entity Migration](https://partnerhelp.netflixstudios.com/hc/en-us/articles/55441377695891-Catalog-Entity-Migration-MID-EID-Terminology-Change) | A ferramenta CLP muda o nome de Movie ID para Entity ID, preservando os números e a busca por ID. O escopo inclui diferentes tipos de conteúdo. | Identidade interna estável, independente do título, idioma e formato. EID da Netflix não é o registro EIDR. |
| [Prime Video Slate](https://videocentral.amazon.com/support/welcome-to-prime-video-slate) | Catalog Manager mostra o estado de publicação; Title Hub centraliza criação e edição durante entrega/publicação. Há entrega individual ou em lote, para cineastas independentes e estúdios. | Acervo operacional e ficha central da obra com seus materiais e estados. |
| [MovieLabs MDDF](https://movielabs.com/md/) e [Common Metadata](https://movielabs.com/md/md/) | Padrões separados para identificação, metadados, entrega e outros aspectos da distribuição. | Modelo próprio pequeno, compatível conceitualmente com futura importação/exportação. Não implementar todo o XML do padrão agora. |
| [MovieLabs Avails](https://movielabs.com/md/avails/) | Disponibilidade inclui tempo, local e regras de negócio; distingue ALID, ContentID e EIDR. | Direitos, territórios e janelas separados da descrição editorial e dos arquivos. |
| [EIDR](https://www.eidr.org/) e [FAQ](https://www.eidr.org/faq) | Identificadores persistentes de conteúdo e versões, com referências alternativas. Não é um provedor completo de metadados. | Referência externa opcional, com origem e nível de identificação. Nunca gerar um suposto EIDR oficial localmente. |
| [ISAN](https://www.isan.org/standard) | ISO 15706 identifica obras audiovisuais registradas, com componentes de obra, episódio e versão. | Referência externa opcional, sem exigir registro para cadastrar material amador. |
| [WIPO, copyright FAQ](https://www.wipo.int/en/web/copyright/faq-copyright) | Na maioria dos países a proteção surge automaticamente; registro não é requisito geral. | Ausência de código externo não equivale a ausência de direitos ou autorização. |

A página genérica de gestão de catálogo do Video Central exigiu sessão. A
conclusão sobre Prime Video se limita à apresentação pública do Slate citada
acima, sem inferir seu banco de dados ou políticas internas de deduplicação.

## Modelo próprio recomendado

1. **Obra** tem ID HANA obrigatório e estável. Título, sinopse, formato, idioma,
   país, imagens e créditos podem mudar sem substituir o ID. Obras profissionais,
   autorais e amadoras entram no mesmo catálogo.
2. **Estrutura editorial** distingue obra, temporada, episódio e versões quando
   aplicável. Filme não precisa apresentar uma temporada fictícia na interface.
   Trailer é material relacionado, sem substituir a identidade da obra principal.
3. **Referências externas** são zero ou muitas, com origem, código, nível do
   objeto identificado e estado de verificação. Exemplos são ISAN, EIDR e código
   fornecido por produtor/distribuidor. Não confundir versões/episódios com obra.
4. **Materiais de mídia** têm identidade própria. Um arquivo de vídeo, áudio,
   legenda, imagem ou novo encode não cria necessariamente uma nova obra. No
   backend, metadados técnicos e referência ao armazenamento pertencem ao asset.
5. **Pessoas e organizações** têm IDs próprios. Participação e função pertencem
   aos créditos. Filmografia é uma consulta desses vínculos, sem listas duplicadas.
6. **Universos** agrupam obras por vínculos N:M e oferecem workspaces no admin.
   Trocar de universo não duplica a obra nem cria por si só outra autorização.
7. **Direitos e disponibilidade** registram a base de uso separadamente, como
   titularidade própria declarada, autorização de terceiro, licença identificada
   ou domínio público documentado, com território/janela quando aplicáveis.
   Pendência não impede catalogar um rascunho; publicação real depende dos gates
   autorizados. Um identificador ISAN/EIDR não prova esses direitos.

A prévia atual só armazena referências opcionais de obra, informadas manualmente,
sem verificação no emissor. Recusa repetir a mesma origem/código em outra ficha,
sem fundir registros automaticamente. A normalização atual só trata espaços nas
extremidades e maiúsculas. Validação oficial de formato, granularidade, equivalência
e consulta de registro ficam para a integração persistente. IDs externos nunca
são obrigatórios para criar obras, filmes ou vídeos amadores.

## Organização para NestJS

Manter o módulo de catálogo próprio no monólito NestJS, usando a arquitetura
[ADR-DATA-001](DATA_ARCHITECTURE.md) e o [grafo canônico](KNOWLEDGE_GRAPH_ARCHITECTURE.md).
Work, Person, Organization, créditos e referências descritivas ficam no grafo;
Universe/WorkUniverse, direitos, publicação e operações de mídia no PostgreSQL.
A API compõe a ficha e aplica autorização. Não trocar essa autoridade por um CMS
ou uma biblioteca de uploads.

| Peça | Uso recomendado | Limite |
|---|---|---|
| [Upload no NestJS](https://docs.nestjs.com/techniques/file-upload.md) | Integração oficial de upload multipart, com validação de tamanho/tipo e adaptação ao transporte instalado. | Transporte de arquivo, não catálogo nem licença de uso. Conferir a versão instalada antes de implementar exemplos da documentação atual. |
| [@nestjs/bullmq e BullMQ](https://docs.nestjs.com/techniques/queues.md) | Filas para inspeção, processamento, geração de miniaturas e tentativas. A documentação recomenda BullMQ como opção em desenvolvimento ativo. | Requer Redis e worker real. O worker HANA atual ainda não executa esse fluxo. Não adicionar Redis apenas para a prévia. |
| [FFprobe](https://ffmpeg.org/ffprobe.html) | Ler duração, streams, codecs, resolução e outros metadados técnicos em saída estruturada. | Não identifica sozinho a obra editorial e não verifica titularidade. Processar fora da requisição HTTP. |
| [MediaInfo](https://mediaarea.net/en/MediaInfo) | Alternativa/complemento de inspeção técnica e tags de arquivos. | Também não substitui cadastro de obra, créditos e direitos. |

As fontes oficiais consultadas oferecem componentes de infraestrutura e padrões;
não estabelecem um módulo NestJS pronto que reúna este domínio de catálogo,
direitos, créditos, universos e publicação. A recomendação é compor essas peças
com módulos próprios, evitando dependências que imponham outro modelo de dados.
Nenhuma biblioteca adicional foi instalada nesta etapa de pesquisa e prévia.

## Próxima etapa persistente

Implementar contratos de API, autorização administrativa, migrations nos bancos
correspondentes, unicidade por origem/namespace/código no nível correto, auditoria,
importação com revisão de candidatos e jobs idempotentes. Usar hash de arquivo
apenas como evidência técnica de duplicidade binária, sem tratá-lo como identidade
da obra. Mesmo título não basta para fusão. Versões, cortes e arquivos diferentes
podem pertencer à mesma obra. Preservar IDs existentes e manter dados sintéticos
nos testes de importação e direitos.
