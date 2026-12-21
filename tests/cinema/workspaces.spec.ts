import { test, expect } from "@playwright/test";
async function confirm(page:import("@playwright/test").Page){const dialog=page.getByRole("dialog",{name:"Confirmar alteração"});await dialog.getByLabel("Motivo").fill("Validar prévia editorial");await dialog.getByRole("button",{name:"Confirmar",exact:true}).click();await expect(dialog).not.toBeVisible();}
test("workspace, ficha e perfil compartilham os mesmos créditos após recarregar",async({page})=>{
  await page.goto("/admin");await expect(page.getByRole("heading",{name:"Seus universos"})).toBeVisible();
  await page.getByLabel("Nome do universo").fill("Cinema de teste");await page.getByRole("button",{name:"Criar universo"}).click();await confirm(page);
  await page.goto("/admin/perfis");await page.getByLabel("Nome do perfil",{exact:true}).fill("Profissional de teste");await page.getByRole("button",{name:"Criar perfil",exact:true}).click();await confirm(page);
  await page.goto("/admin/obras/quando-floresce");await page.getByRole("tab",{name:"Visão geral",exact:true}).click();await page.getByLabel("Cinema de teste",{exact:true}).check();await page.getByRole("button",{name:"Salvar universos"}).click();await confirm(page);
  await page.getByRole("tab",{name:"Créditos",exact:true}).click();await page.locator("select[name=profile]").selectOption({label:"Profissional de teste · Pessoa"});await page.getByLabel("Função",{exact:true}).fill("Direção");await page.getByRole("button",{name:"Vincular à obra"}).click();await confirm(page);
  await page.getByRole("link",{name:"Profissional de teste",exact:true}).click();await expect(page.getByRole("heading",{name:"Profissional de teste"})).toBeVisible();await expect(page.getByText("Direção",{exact:true})).toBeVisible();
  await page.reload();await page.getByRole("link",{name:"Quando Floresce",exact:true}).click();await page.getByRole("region",{name:"Estrutura de mídias"}).getByRole("button",{name:"Adicionar trailer",exact:true}).click();await page.getByLabel("Título da mídia").fill("Trailer de demonstração");await page.getByRole("region",{name:"Detalhes da mídia"}).getByRole("button",{name:"Adicionar trailer",exact:true}).click();await confirm(page);await expect(page.getByRole("heading",{name:"Trailer de demonstração"})).toBeVisible();
  await page.goto("/admin/obras");await page.getByLabel("Universo",{exact:true}).selectOption({label:"Cinema de teste"});await expect(page.getByRole("heading",{name:"Quando Floresce",exact:true})).toBeVisible();await expect(page.locator(".workspace-grid .workspace-card")).toHaveCount(1);
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test("organização pode participar de várias obras e remover um vínculo sem apagar o perfil",async({page})=>{
  await page.goto("/admin/perfis");await page.getByLabel("Tipo",{exact:true}).selectOption("Organização");await page.getByLabel("Nome do perfil",{exact:true}).fill("Estúdio de teste");await page.getByRole("button",{name:"Criar perfil",exact:true}).click();await confirm(page);
  for(const slug of ["quando-floresce","depois-da-chuva"]){
    await page.goto("/admin/obras/"+slug);await page.getByRole("tab",{name:"Créditos",exact:true}).click();await page.locator("select[name=profile]").selectOption({label:"Estúdio de teste · Organização"});await page.getByLabel("Função",{exact:true}).fill("Produção");await page.getByRole("button",{name:"Vincular à obra"}).click();await confirm(page);
  }
  await page.getByRole("link",{name:"Estúdio de teste",exact:true}).click();await expect(page.getByRole("link",{name:"Quando Floresce",exact:true})).toBeVisible();await expect(page.getByRole("link",{name:"Depois da Chuva",exact:true})).toBeVisible();
  await page.getByRole("link",{name:"Quando Floresce",exact:true}).click();await page.getByRole("tab",{name:"Créditos",exact:true}).click();await page.getByRole("button",{name:"Remover crédito de Estúdio de teste",exact:true}).click();await confirm(page);
  await page.goto("/admin/perfis");await page.getByRole("link").filter({has:page.getByRole("heading",{name:"Estúdio de teste",exact:true})}).click();await expect(page.getByRole("link",{name:"Quando Floresce",exact:true})).toHaveCount(0);await expect(page.getByRole("link",{name:"Depois da Chuva",exact:true})).toBeVisible();
});

test("código HANA encontra a obra por identidade estável e combina com o workspace",async({page})=>{
  await page.goto("/admin/obras/quando-floresce");
  const field=page.getByLabel("Código HANA da obra",{exact:true});await expect(field).toHaveAttribute("readonly","");
  const id=await field.inputValue();expect(id.length).toBeGreaterThan(0);
  await page.getByRole("button",{name:"Editar obra",exact:true}).click();await page.getByLabel("Título",{exact:true}).fill("Título alterado para teste");await page.getByRole("button",{name:"Salvar obra",exact:true}).click();await confirm(page);
  await expect(field).toHaveValue(id);await page.reload();await expect(field).toHaveValue(id);
  await page.goto("/admin/obras");await page.getByText("Filtros por código",{exact:true}).click();await page.getByLabel("Código HANA da obra",{exact:true}).fill("  "+id.toUpperCase()+"  ");
  await expect(page.locator(".workspace-grid .workspace-card")).toHaveCount(1);await expect(page.getByRole("heading",{name:"Título alterado para teste",exact:true})).toBeVisible();
  await page.getByLabel("Buscar obra",{exact:true}).fill("outro título");await expect(page.locator(".workspace-grid .workspace-card")).toHaveCount(0);
  await page.getByRole("button",{name:"Limpar busca",exact:true}).click();await expect(page.locator(".workspace-grid .workspace-card")).toHaveCount(9);
  await page.getByLabel("Código HANA da obra",{exact:true}).fill(id+"-inexistente");await expect(page.locator(".workspace-grid .workspace-card")).toHaveCount(0);
});

test("referências externas são opcionais, pesquisáveis e não substituem o ID HANA",async({page})=>{
  await page.goto("/admin/obras/quando-floresce");const hana=await page.getByLabel("Código HANA da obra",{exact:true}).inputValue();
  await page.getByRole("tab",{name:"Visão geral",exact:true}).click();await page.getByLabel("Origem do identificador",{exact:true}).fill("Produtor de teste");await page.getByLabel("Código externo",{exact:true}).fill("AMADOR-001");await page.getByRole("button",{name:"Adicionar identificador",exact:true}).click();await confirm(page);
  await expect(page.getByLabel("Código HANA da obra",{exact:true})).toHaveValue(hana);await expect(page.getByText("Informado manualmente · não verificado no emissor",{exact:true})).toBeVisible();
  await page.goto("/admin/obras");await page.getByText("Filtros por código",{exact:true}).click();await page.getByLabel("Código externo opcional",{exact:true}).fill(" amador-001 ");await expect(page.locator(".workspace-grid .workspace-card")).toHaveCount(1);await page.getByLabel("Origem externa",{exact:true}).selectOption("PRODUTOR DE TESTE");await expect(page.getByRole("heading",{name:"Quando Floresce",exact:true})).toBeVisible();
  await page.goto("/admin/obras/depois-da-chuva");await page.getByRole("tab",{name:"Visão geral",exact:true}).click();await page.getByLabel("Origem do identificador",{exact:true}).fill("produtor de teste");await page.getByLabel("Código externo",{exact:true}).fill("AMADOR-001");await page.getByRole("button",{name:"Adicionar identificador",exact:true}).click();await expect(page.getByRole("alert").filter({hasText:"outra obra"})).toBeVisible();await expect(page.getByRole("dialog")).toHaveCount(0);
});
