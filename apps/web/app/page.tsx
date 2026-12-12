import { ConsumerShell } from "@hana/ui/consumer-shell";

export default function Home() {
  return <ConsumerShell pathname="/">
    <main aria-labelledby="home-title">
      <p>HANA Media System</p>
      <h1 id="home-title">Doramas</h1>
      <p>Obras publicadas aparecerão aqui.</p>
    </main>
  </ConsumerShell>;
}
