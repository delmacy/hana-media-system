import { notFound, redirect } from "next/navigation";

// Discard provider query parameters. Only the authenticated API can report a paid order.
export default async function PaymentReturn({params}:{params:Promise<{resultado:string}>}) {
  if(!["sucesso","pendente","falha"].includes((await params).resultado))notFound();
  redirect("/conta/assinatura/retorno");
}
