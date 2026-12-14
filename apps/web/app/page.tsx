import { redirect } from "next/navigation";
import { ConsumerShell } from "@hana/ui/consumer-shell";

export default function Home() {
  if (process.env.NODE_ENV === "development") redirect("/dev/home");
  return <ConsumerShell pathname="/">
    <main aria-labelledby="home-title">
      <p>HANA Media System</p>
      <h1 id="home-title">Doramas</h1>
      <p>Obras publicadas aparecerão aqui.</p>
    </main>
  </ConsumerShell>;
}
