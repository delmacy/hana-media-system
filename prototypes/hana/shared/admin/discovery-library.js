// Same V2 screens with or without the supplemental demonstration library.
const discoveryPreview=params.get("v")!=="1"&&params.get("lab")!=="classico";
const sampleLibrary=discoveryPreview&&["catalogo","pesquisa"].includes(params.get("lab"));
if(sampleLibrary){
 const talent={
  Coreia:["Han Yuna","Seo Jiho","Park Nari","Kang Doyun","Lee Sora","Min Taewon","Jin Ara","Oh Sejin","Yu Haneul","Choi Iseul"],
  China:["Lin Yue","Chen Wei","Su Lan","Luo Ming","Zhou Yan","Guo Qiao","Wen Li","Jiang Tao","Bai Ning","He Rui"],
  Japão:["Aoi Mori","Ren Takeda","Hana Kurose","Sota Miura","Yui Kanda","Kei Mizuno","Rin Akiyama","Nao Fujita","Emi Shiraishi","Riku Arai"]
 };
 // Title, origin, genre, episode counts (empty for films), year, rating, views in thousands, synopsis.
 const library=[
 ["Chuva de Abril","Coreia","Romance",[12],2026,4.9,346,"Uma meteorologista promete a um vendedor de guarda-chuvas que vai descobrir por que só chove na rua dele."],
 ["O Último Trem de Kyoto","Japão","Mistério",[8],2024,4.7,213,"Toda sexta, uma passageira desce numa estação demolida há vinte anos. O novo maquinista decide segui-la."],
 ["O Jardim de Jade","China","Histórico",[16,12],2023,4.8,286,"A jardineira do palácio encontra uma confissão escondida na disposição das peônias imperiais."],
 ["Seul às 3 da Manhã","Coreia","Suspense",[10],2025,4.6,152,"Uma operadora da madrugada recebe uma chamada de socorro do próprio apartamento."],
 ["Receita para Dois","Japão","Comédia",[],2022,4.3,89,"Dois cozinheiros rivais herdam a mesma cozinha de oito metros quadrados em Osaka."],
 ["Cartas de Xangai","China","Drama",[14],2021,4.5,125,"Uma carteira aposentada procura os destinatários de uma mala de cartas nunca entregues."],
 ["A Lua que Ficou","Coreia","Fantasia",[8,8],2025,4.8,319,"A lua desaparece dos observatórios e reaparece no espelho de uma pequena oficina de Seul."],
 ["Maré de Inverno","Japão","Drama",[],2020,4.4,64,"Após a morte do pai, duas irmãs precisam conduzir juntas a última viagem do barco da família."],
 ["Linha Vermelha","China","Ação",[12],2026,4.7,245,"Uma ciclista cruza a cidade para entregar uma gravação antes que a última ponte seja interditada."],
 ["Café das Segundas","Coreia","Comédia",[16],2024,4.5,174,"Uma cafeteria que só abre às segundas vira ponto de encontro de gente que pediu demissão."],
 ["O Som da Chuva","Japão","Musical",[6],2023,4.6,118,"Uma percussionista grava sons de tempestades para terminar o disco abandonado pelo irmão."],
 ["Nove Portões","China","Fantasia",[18,18],2025,4.9,402,"Um aprendiz de cartógrafo precisa apagar nove portões de um mapa antes que se abram na cidade."],
 ["A Testemunha do 402","Coreia","Policial",[],2021,4.2,92,"Uma dubladora reconhece na voz de um desconhecido o único indício de um crime sem imagens."],
 ["Verão em Nara","Japão","Romance",[10],2026,4.7,224,"Dois estudantes reconstroem uma trilha de fotografias para reunir um casal separado há meio século."],
 ["O Chá das Seis","China","Família",[20],2022,4.3,83,"Três gerações disputam o futuro de uma casa de chá durante os preparativos para um casamento."],
 ["Minuto Zero","Coreia","Ficção científica",[6],2025,4.8,268,"Uma engenheira recebe dados de um satélite que ainda não foi lançado. Cada pacote antecipa um acidente."],
 ["As Lanternas de Kyoto","Japão","Histórico",[9],2024,4.5,106,"Uma aprendiz de artesã usa lanternas de papel para guiar famílias fugitivas durante um cerco."],
 ["Dois Bilhetes para o Norte","China","Romance",[],2023,4.6,160,"Um erro na reserva leva dois desconhecidos ao mesmo assento numa longa viagem de trem."],
 ["Sob a Neve de Seul","Coreia","Mistério",[12],2020,4.4,111,"Pegadas na neve levam uma repórter a um cinema fechado que ainda vende ingressos."],
 ["Arquivo 27","Japão","Policial",[8,6],2025,4.7,197,"Um arquivista e uma detetive investigam o único processo que some toda vez que alguém o digitaliza."],
 ["O Pavilhão das Sombras","China","Suspense",[15],2024,4.6,143,"Durante uma restauração, uma arquiteta descobre que uma das salas do teatro não aparece na planta."],
 ["Amanhã, às Oito","Coreia","Romance",[],2022,4.5,131,"A cada manhã, uma pianista e um jardineiro têm oito minutos para conversar antes de seus ônibus partirem."],
 ["Clube dos Dias Livres","Japão","Comédia",[10],2021,4.2,72,"Funcionários de uma loja de conveniência inventam um clube para conseguir folgas no mesmo dia."],
 ["A Cidade Submersa","China","Ficção científica",[8],2026,4.8,301,"Uma mergulhadora encontra sinais de uma eleição em andamento numa cidade evacuada décadas antes."],
 ["Ecos do Palácio","Coreia","Histórico",[16],2023,4.7,226,"Uma musicista da corte percebe que os erros da orquestra formam uma mensagem para o rei."],
 ["Última Volta","Japão","Ação",[],2024,4.4,137,"Uma ex-piloto volta ao circuito para provar que a colisão que encerrou sua carreira foi planejada."],
 ["Primavera em Pequim","China","Família",[22],2025,4.6,167,"Um avô transforma seu quintal em escola de pipas para reunir os netos antes da mudança."],
 ["Estação das Estrelas","Coreia","Musical",[12],2026,4.5,45,"Uma banda de rua recebe a missão de reabrir uma estação de rádio com um único microfone."],
 ["O Jardim das Horas","Japão","Fantasia",[8],2026,4.3,38,"Em um jardim escondido, cada flor devolve uma hora perdida e cobra uma lembrança em troca."],
 ["Quando o Rio Voltar","China","Drama",[18],2026,4.6,57,"Um fotógrafo retorna à aldeia natal para retratar a primeira cheia desde a construção da barragem."]
 ];
 library.forEach(([title,country,genre,counts,year,rating,views,synopsis],n)=>{
  const i=works.length,film=!counts.length,people=talent[country],lead=Math.floor(n/3);
  works.push([title,country,genre,"#604974","#211b34"]);
  seasonFixtures[i]=film?[1]:counts;
  const r=adminRecord(i);
  // Exclude previews from the persisted Studio snapshot and cross-tab comparisons.
  Object.defineProperty(adminData,i,{enumerable:false});
  r.workId="demo-discovery-"+(n+1);
  r.synopsis=synopsis;
  r.cast=[0,3,7].map(offset=>people[(lead+offset)%people.length]);
  r.preview={film,poster:n,year:String(year),rating:rating.toFixed(1).replace(".",","),views:views+" mil",
   length:film?["1h 42min","1h 56min","2h 04min"][lead%3]:counts.length>1?counts.length+" temp.":counts[0]+" eps"};
  if(film)r.episodes[0].title=title;
  if(n>=27)for(const ep of r.episodes)ep.workId=r.workId;
 });
}
