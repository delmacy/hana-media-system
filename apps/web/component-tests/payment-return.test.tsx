import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CustomerService } from "../features/identity/customer";

afterEach(()=>vi.unstubAllGlobals());
it("rechecks payment and offers access only after a separate pass confirmation",async()=>{
  let status="pending",active=false;
  const api=vi.fn(async (url:string)=>Response.json(url.endsWith("/pass")?
    {active,validUntil:active?new Date(Date.now()+86400000).toISOString():null}:
    {items:[{id:"order",amount:"990",currency:"BRL",createdAt:new Date().toISOString(),status}]}));
  vi.stubGlobal("fetch",api);
  render(<CustomerService id={19}/>);
  await screen.findByText(/Aguardando confirmação/);
  expect(screen.queryByText(/Ver acervo/)).toBeNull();
  status="paid";
  fireEvent.click(screen.getByText("Atualizar situação"));
  await screen.findByText(/Conferir vigência/);
  await waitFor(()=>expect(api.mock.calls.some(([url])=>url.endsWith("/pass"))).toBe(true));
  expect(screen.queryByText(/Ver acervo/)).toBeNull();
  active=true;
  fireEvent.click(screen.getByText("Atualizar situação"));
  expect(await screen.findByText(/Ver acervo/)).toHaveAttribute("href","/catalogo/doramas");
});
