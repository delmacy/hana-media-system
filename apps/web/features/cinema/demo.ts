import { season, type Work } from "./model";
const records = [
  {
    "id": "quando-floresce",
    "slug": "quando-floresce",
    "title": "Quando Floresce",
    "country": "Coreia",
    "genre": "Romance",
    "summary": "De volta a Seul, uma florista reencontra o primeiro amor na última noite antes de fechar a loja da família.",
    "poster": "/api/dev/cinema/work-001.webp",
    "art": "/api/dev/cinema/blossom.webp",
    "counts": [
      8,
      4
    ],
    "cast": [
      "Han Seo-jin",
      "Kim Min-joon"
    ],
    "film": false,
    "year": 2026,
    "rating": "9.6"
  },
  {
    "id": "depois-da-chuva",
    "slug": "depois-da-chuva",
    "title": "Depois da Chuva",
    "country": "China",
    "genre": "Drama",
    "summary": "Uma tempestade paralisa Xangai e reúne dois desconhecidos que têm muito a esconder.",
    "poster": "/api/dev/cinema/work-011.webp",
    "art": "/api/dev/cinema/stage-007.webp",
    "counts": [
      8,
      12,
      6
    ],
    "cast": [
      "Lin Yu",
      "Chen Wei"
    ],
    "film": false,
    "year": 2025,
    "rating": "9.5"
  },
  {
    "id": "ceu-de-inverno",
    "slug": "ceu-de-inverno",
    "title": "Céu de Inverno",
    "country": "Japão",
    "genre": "Romance",
    "summary": "No inverno mais frio de Tóquio, uma fotógrafa encontra nas ruas os rastros de um amor perdido.",
    "poster": "/api/dev/cinema/work-028.webp",
    "art": "/api/dev/cinema/stage-009.webp",
    "counts": [
      8
    ],
    "cast": [
      "Yuki Sato",
      "Ren Ito"
    ],
    "film": false,
    "year": 2024,
    "rating": "9.4"
  },
  {
    "id": "entre-dois-mundos",
    "slug": "entre-dois-mundos",
    "title": "Entre Dois Mundos",
    "country": "Coreia",
    "genre": "Fantasia",
    "summary": "Um antigo portão em Seul se abre à meia-noite. Do outro lado, alguém ainda espera por ela.",
    "poster": "/api/dev/cinema/work-003.webp",
    "art": "/api/dev/cinema/stage-004.webp",
    "counts": [
      8,
      6,
      12,
      4,
      10,
      3
    ],
    "cast": [
      "Han Seo-jin",
      "Kim Min-joon"
    ],
    "film": false,
    "year": 2023,
    "rating": "9.3"
  },
  {
    "id": "a-ultima-carta",
    "slug": "a-ultima-carta",
    "title": "A Última Carta",
    "country": "China",
    "genre": "Drama",
    "summary": "Uma carta guardada por trinta anos muda o destino de duas famílias.",
    "poster": "/api/dev/cinema/work-015.webp",
    "art": "/api/dev/cinema/stage-008.webp",
    "counts": [
      1
    ],
    "cast": [
      "Lin Yu",
      "Chen Wei"
    ],
    "film": true,
    "year": 2026,
    "rating": "9.2"
  },
  {
    "id": "luzes-da-cidade",
    "slug": "luzes-da-cidade",
    "title": "Luzes da Cidade",
    "country": "Coreia",
    "genre": "Drama",
    "summary": "Um pianista sem palco e uma repórter noturna dividem o último trem da cidade.",
    "poster": "/api/dev/cinema/work-002.webp",
    "art": "/api/dev/cinema/stage-003.webp",
    "counts": [
      8
    ],
    "cast": [
      "Han Seo-jin",
      "Kim Min-joon"
    ],
    "film": false,
    "year": 2025,
    "rating": "9.1"
  },
  {
    "id": "primavera-silenciosa",
    "slug": "primavera-silenciosa",
    "title": "Primavera Silenciosa",
    "country": "Japão",
    "genre": "Romance",
    "summary": "Na primeira florada do ano, uma promessa de infância volta a ganhar sentido.",
    "poster": "/api/dev/cinema/work-024.webp",
    "art": "/api/dev/cinema/stage-001.webp",
    "counts": [
      8
    ],
    "cast": [
      "Yuki Sato",
      "Ren Ito"
    ],
    "film": false,
    "year": 2024,
    "rating": "9.0"
  },
  {
    "id": "caminhos-de-seda",
    "slug": "caminhos-de-seda",
    "title": "Caminhos de Seda",
    "country": "China",
    "genre": "Histórico",
    "summary": "Uma jovem artesã atravessa o império para salvar o nome de sua família.",
    "poster": "/api/dev/cinema/work-018.webp",
    "art": "/api/dev/cinema/stage-006.webp",
    "counts": [
      0
    ],
    "cast": [
      "Lin Yu",
      "Chen Wei"
    ],
    "film": false,
    "year": 2023,
    "rating": "8.9"
  },
  {
    "id": "ao-seu-lado",
    "slug": "ao-seu-lado",
    "title": "Ao Seu Lado",
    "country": "Coreia",
    "genre": "Romance",
    "summary": "Dois vizinhos descobrem que a distância entre suas casas esconde anos de desencontros.",
    "poster": "/api/dev/cinema/work-009.webp",
    "art": "/api/dev/cinema/stage-002.webp",
    "counts": [
      8
    ],
    "cast": [
      "Han Seo-jin",
      "Kim Min-joon"
    ],
    "film": false,
    "year": 2026,
    "rating": "8.8"
  }
];
export function demoWorks(): Work[] {
  return records.map(({counts,...work}) => ({...work, seasons: counts.map((count,i)=>season(i+1,count))}));
}
