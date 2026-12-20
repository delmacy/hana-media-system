import Link from "next/link";
export default function NotFound() {
  return <main className="cinema inset" data-page="PG-033"><h1>Página não encontrada</h1>
    <p>O endereço pode ter mudado.</p><Link className="pill" href="/">Início</Link> <Link className="pill" href="/mapa">Mapa do site</Link>
  </main>;
}
