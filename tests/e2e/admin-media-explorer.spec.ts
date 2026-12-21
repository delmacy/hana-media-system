import { expect, test, type Page } from "@playwright/test";
async function confirm(page:Page){const dialog=page.getByRole("dialog",{name:"Confirmar alteração"});await dialog.getByLabel("Motivo").fill("Organização local de mídia");await dialog.getByRole("button",{name:"Confirmar",exact:true}).click();await expect(dialog).toHaveCount(0);}

test("explorer adds season, episode and its thumbnail without losing the draft",async({page})=>{
  await page.goto("/admin/obras/quando-floresce");
  const tree=page.getByRole("region",{name:"Estrutura de mídias"});
  const detail=page.getByRole("region",{name:"Detalhes da mídia"});
  await expect(page.getByRole("tab",{name:"Mídias",exact:true})).toHaveAttribute("aria-selected","true");
  await tree.getByRole("button",{name:"Adicionar temporada",exact:true}).click();
  await detail.getByLabel("Número da temporada").fill("3");
  await detail.getByRole("button",{name:"Adicionar temporada",exact:true}).click();await confirm(page);
  await expect(tree.getByRole("button",{name:"Adicionar episódio à temporada 3",exact:true})).toBeVisible();
  await tree.getByRole("button",{name:"Adicionar episódio à temporada 3",exact:true}).click();
  await detail.getByLabel("Título do episódio").fill("Um novo começo");
  await page.getByRole("tab",{name:"Visão geral",exact:true}).click();
  await page.getByRole("tab",{name:"Mídias",exact:true}).click();
  await expect(detail.getByLabel("Título do episódio")).toHaveValue("Um novo começo");
  await detail.getByRole("button",{name:"Adicionar episódio",exact:true}).click();
  await page.getByRole("dialog",{name:"Confirmar alteração"}).getByRole("button",{name:"Cancelar",exact:true}).click();
  await expect(detail.getByLabel("Título do episódio")).toHaveValue("Um novo começo");
  await detail.getByRole("button",{name:"Adicionar episódio",exact:true}).click();await confirm(page);
  await expect(detail.getByRole("heading",{name:"Um novo começo",exact:true})).toBeVisible();
  await detail.getByRole("button",{name:"Adicionar thumbnail ao episódio"}).click();
  await detail.getByLabel("Título da mídia").fill("Thumb do episódio");
  await detail.getByLabel("Arquivo de demonstração").setInputFiles("apps/web/fixtures/cinema/blossom.webp");
  await expect(detail.getByLabel("Associar imagem a")).toHaveValue("t3e1");
  await detail.getByRole("button",{name:"Adicionar thumbnail",exact:true}).click();await confirm(page);
  await expect(detail.getByRole("img",{name:"Thumb do episódio"})).toBeVisible();
  await page.reload();
  await tree.getByRole("button",{name:"Expandir Temporada 3",exact:true}).click();
  await tree.getByRole("button",{name:"Thumb do episódio",exact:true}).click();
  await expect(detail.getByRole("img",{name:"Thumb do episódio"})).toBeVisible();
  await expect(detail.getByText("Um novo começo",{exact:true})).toBeVisible();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("hana.preview.studio.v2")!));
  expect(saved.items.find((r:{work:{id:string}})=>r.work.id==="quando-floresce").work.seasons[2].episodes).toHaveLength(1);
});

test("film, trailer, photos and extras remain scoped to their work and folder",async({page})=>{
  await page.goto("/admin/obras/quando-floresce");
  const tree=page.getByRole("region",{name:"Estrutura de mídias"});const detail=page.getByRole("region",{name:"Detalhes da mídia"});
  for(const kind of ["filme","trailer","foto","bastidores","spin-off"]){
    await tree.getByRole("button",{name:"Adicionar "+kind,exact:true}).click();
    await detail.getByLabel("Título da mídia").fill("Teste "+kind);
    await detail.getByRole("button",{name:"Adicionar "+kind,exact:true}).click();await confirm(page);
    await expect(detail.getByRole("heading",{name:"Teste "+kind,exact:true})).toBeVisible();
  }
  await page.reload();
  await tree.getByRole("button",{name:"Expandir Spin-offs",exact:true}).click();
  await tree.getByRole("button",{name:"Teste spin-off",exact:true}).click();
  await expect(detail.getByRole("heading",{name:"Teste spin-off",exact:true})).toBeVisible();
  await page.goto("/admin/obras/depois-da-chuva");await expect(tree.getByRole("button",{name:/Teste /})).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});
  await tree.getByRole("button",{name:"Adicionar trailer",exact:true}).click();
  await expect(detail.getByLabel("Título da mídia")).toBeVisible();
  for(const width of [390,320]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);}
});

test("duplicate season and unsupported image report errors without mutating catalog",async({page})=>{
  await page.goto("/admin/obras/quando-floresce");const tree=page.getByRole("region",{name:"Estrutura de mídias"});const detail=page.getByRole("region",{name:"Detalhes da mídia"});
  await tree.getByRole("button",{name:"Adicionar temporada",exact:true}).click();await detail.getByLabel("Número da temporada").fill("1");await detail.getByRole("button",{name:"Adicionar temporada",exact:true}).click();await expect(detail.getByRole("alert")).toContainText("disponível");await expect(page.getByRole("dialog")).toHaveCount(0);
  await detail.getByRole("button",{name:"Cancelar",exact:true}).click();
  await tree.getByRole("button",{name:"Adicionar thumbnail",exact:true}).click();await detail.getByLabel("Título da mídia").fill("Inválida");await detail.getByLabel("Arquivo de demonstração").setInputFiles({name:"invalid.svg",mimeType:"image/svg+xml",buffer:Buffer.from("<svg/>")});await detail.getByRole("button",{name:"Adicionar thumbnail",exact:true}).click();await expect(detail.getByRole("alert")).toContainText("PNG, JPEG ou WebP");await expect(page.getByRole("dialog")).toHaveCount(0);
});
