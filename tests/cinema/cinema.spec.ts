import { test, expect, type Page } from "@playwright/test";

const routes = [[1,"/"],[2,"/catalogo/doramas"],[3,"/obra/quando-floresce"],[4,"/assistir/quando-floresce/t1e1"],[5,"/buscar"],[6,"/biblioteca"],[9,"/conta"],[20,"/conta/perfil"],[21,"/conta/configuracoes"],[11,"/conta/dispositivos"],[8,"/vincular"],[10,"/conta/assinatura"],[22,"/conta/passes"],[23,"/conta/planos"],[24,"/conta/pagamentos"],[19,"/conta/assinatura/retorno"],[25,"/conta/regularizar"],[7,"/login"],[26,"/verificar"],[27,"/ajuda"],[28,"/ajuda/relatar"],[29,"/privacidade"],[30,"/termos"],[31,"/conta/excluir"],[32,"/mapa"],[33,"/nao-encontrada"]] as const;
const admin=["","/universos","/obras","/obras/quando-floresce","/obras/quando-floresce/episodios","/ingestao","/curadoria","/comercial","/assinaturas","/financeiro","/usuarios","/operacao"];
const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
async function open(page:Page,path:string) {
  await page.goto(path);
  await expect(page.locator('.cinema[data-ready="true"]')).toBeVisible({timeout:20000});
}
test("todos os destinos do assinante e o fallback",async({page})=>{
  test.setTimeout(150000);
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  for(const [id,path] of routes){
    await page.goto(path);
    await expect(page.locator('[data-page="PG-'+String(id).padStart(3,"0")+'"]'),path).toBeVisible();
    await expect(page.getByText("Central editorial")).toHaveCount(0);
    await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
  }
  for(const path of ["/catalogo/animes","/nao-existe","/obra/a/b"]){
    await page.goto(path);
    await expect(page.getByRole("heading",{name:"Página não encontrada"})).toBeVisible();
  }
  expect(errors).toEqual([]);
});
test("12 destinos editoriais e componentes compartilhados",async({page})=>{
  test.setTimeout(120000);
  for(const [i,path] of admin.entries()){
    await page.goto("/admin"+path);
    await expect(page.locator('[data-admin-page="PG-'+(101+i)+'"]')).toBeVisible();
    if(i===2)await expect(page.locator(".workspace-grid .workspace-card")).toHaveCount(9);
    if(i===3)await expect(button(page,"Editar obra")).toBeVisible();
  }
});
for(const [width,height] of [[320,680],[390,844],[412,915],[844,390],[1366,768]]){
  test("Cinema responsivo "+width,async({page})=>{
    test.setTimeout(60000);
    await page.setViewportSize({width,height});
    await open(page,"/");
    await expect(page.locator(".vhero h1")).toHaveText("Quando Floresce");
    await expect.poll(()=>page.locator(".vart").evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('[data-motion=inertia]')).toHaveCount(1);
    await expect(page.getByRole("region",{name:"Novidades"}).locator("[data-motion=inertia]")).toBeVisible();
    await button(page,"Próximo destaque").click();
    await expect(page.locator(".vhero h1")).toHaveText("Depois da Chuva");
    await page.getByRole("region",{name:"Novidades"}).locator(".vface").first().click();
    await expect(page.locator(width<=720?"dialog.panel":".expansion")).toBeVisible();
    await button(page,"Fechar").click();
    await open(page,"/obra/quando-floresce");
    await button(page,"Temporada 1").click();
    await page.getByRole("button",{name:/Temporada 2.*4 episódios/}).click();
    await expect(page.locator(".episodeGrid button")).toHaveCount(4);
    await button(page,"Episódio 1").click();
    await expect(page.locator("video")).toBeVisible({timeout:15000});
    await expect(page).toHaveURL(/t2e1/);
    await expect.poll(()=>page.locator("video").evaluate((el:HTMLVideoElement)=>el.readyState)).toBeGreaterThan(0);
    await button(page,"Reproduzir").click();await button(page,"Pausar").click();
    await button(page,"Configurações").click();
    await page.getByLabel("Velocidade").selectOption("1.5");
    await expect(page.locator("video")).toHaveJSProperty("playbackRate",1.5);
    await page.getByLabel("Legendas").uncheck();
    await button(page,"Fechar").click();await button(page,"Bloquear").click();
    await expect(button(page,"Som")).toHaveCount(0);
    await button(page,"Desbloquear").click();
    await button(page,"Som").click();await expect(page.locator("video")).toHaveJSProperty("muted",true);
    await button(page,"Episódios").click();await expect(button(page,"Temporada 2")).toBeVisible();
    await button(page,"Fechar").click();await button(page,"Próximo episódio").click();
    await expect(page).toHaveURL(/t2e2/);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
test("busca sem acentos, formatos, lista e persistência",async({page})=>{
  await open(page,"/buscar");
  await page.getByLabel("Busca",{exact:true}).fill("ceu");
  await expect(page.locator(".vtile")).toHaveCount(1);
  await button(page,"Céu de Inverno").click();
  await page.locator(".expansion").getByRole("button",{name:"Minha lista"}).click();
  await page.getByLabel("Formato").selectOption("Filme");
  await expect(page.getByText("Nenhuma obra encontrada.",{exact:false})).toBeVisible();
  await button(page,"Limpar filtros").click();await page.getByLabel("Visualização").selectOption("lista");
  await expect(page.locator(".vlist .vtile")).toHaveCount(9);
  await open(page,"/biblioteca");await expect(button(page,"Céu de Inverno")).toBeVisible();
  await button(page,"Histórico").click();await button(page,"Remover Quando Floresce").click();
  await button(page,"Confirmar remoção").click();await expect(page.getByText("Ainda não há obras aqui.")).toBeVisible();
});
test("acesso, retorno, fim de ciclo, recusa e regularização",async({page})=>{
  await open(page,"/conta");
  await button(page,"Sair").click();await expect(page).toHaveURL(/login/);
  await open(page,"/obra/depois-da-chuva");await button(page,"Assistir").click();
  await page.getByLabel("Celular de teste").fill("51999999999");
  await button(page,"Enviar código").click();await page.getByLabel("Código",{exact:true}).fill("111111");
  await button(page,"Verificar").click();await expect(page.getByText("Código inválido.")).toBeVisible();
  await page.getByLabel("Código",{exact:true}).fill("123456");await button(page,"Verificar").click();
  await expect(page).toHaveURL(/assistir\/depois-da-chuva/);
  await open(page,"/conta/assinatura");await button(page,"Cancelar renovação").click();await button(page,"Confirmar").click();
  await button(page,"Simular fim do ciclo").click();await open(page,"/obra/depois-da-chuva");
  await button(page,"Continuar").or(button(page,"Assistir")).click();await button(page,"Reativar assinatura").click();
  await button(page,"Simular recusa").click();await button(page,"Tentar novamente").click();
  await button(page,"Simular aprovação").click();await button(page,"Voltar a assistir").click();
  await expect(page).toHaveURL(/assistir\/depois-da-chuva/);
});
test("publicação só após confirmação e motivo privado",async({page})=>{
  await page.goto("/admin/obras/quando-floresce");
  await button(page,"Editar obra").click();
  await page.getByLabel("Título").fill("Flor de teste");
  await button(page,"Salvar obra").click();
  await page.getByLabel("Motivo").fill("Nota interna exclusiva");
  await button(page,"Confirmar").click();await expect(page.getByRole("heading",{name:"Flor de teste",exact:true})).toBeVisible();
  await open(page,"/");await expect(page.locator(".vhero h1")).toHaveText("Flor de teste");
  expect(await page.evaluate(()=>localStorage.getItem("hana.preview.catalog.v2"))).not.toContain("Nota interna exclusiva");
  await expect(button(page,"Editar obra")).toHaveCount(0);
  await page.goto("/admin/operacao");await expect(page.getByText("Nota interna exclusiva")).toBeVisible();
});

test("dispositivos, preferências e relato persistem na prévia",async({page})=>{
  await open(page,"/vincular");
  await page.getByLabel(/Código da TV/).fill("654321");
  await button(page,"Vincular").click();
  await button(page,"TV de teste · Desconectar").click();
  await button(page,"Confirmar").click();
  await expect(button(page,"TV de teste · Desconectar")).toHaveCount(0);
  await open(page,"/conta/configuracoes");await button(page,"Legendas · Ativadas").click();
  await open(page,"/assistir/quando-floresce/t1e1");await button(page,"Configurações").click();
  await expect(page.getByLabel("Legendas")).not.toBeChecked();
  await open(page,"/ajuda/relatar");
  await page.getByLabel("Descreva o problema").fill("Relato sintético");
  await button(page,"Registrar relato").click();
  await expect(page.getByRole("status")).toContainText("Relato salvo");
});
test("movimento reduzido, filtro por país e retorno sem sessão",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await open(page,"/");
  await expect(page.locator(".vface img").first()).toHaveCSS("transform","none");
  await page.getByLabel("País",{exact:true}).selectOption("Japão");
  await expect(page.locator(".vhero h1")).toHaveText("Céu de Inverno");
  await open(page,"/conta");await button(page,"Sair").click();
  await expect(page).toHaveURL(/login/);
  await open(page,"/assistir/quando-floresce/t1e1");
  await expect(page.locator("video")).toHaveCount(0);
  await expect(button(page,"Regularizar acesso")).toBeVisible();
});
test("admin cria rascunho, adiciona temporada e publica",async({page})=>{
  test.setTimeout(60000);
  async function confirm(){
    await page.getByLabel("Motivo").fill("Prévia sintética");
    await button(page,"Confirmar").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.goto("/admin/obras");await button(page,"Nova obra").click();
  await page.getByLabel("Título").fill("Obra sintética");
  await button(page,"Salvar obra").click();await confirm();
  await open(page,"/buscar");await expect(button(page,"Obra sintética")).toHaveCount(0);
  await page.goto("/admin/obras");await page.getByRole("link").filter({has:page.getByRole("heading",{name:"Obra sintética",exact:true})}).click();
  await page.getByRole("tab",{name:"Mídias",exact:true}).click();
  await page.getByRole("link",{name:"Gerir temporadas e episódios"}).click();
  await page.getByLabel("Quantidade de episódios").fill("3");await button(page,"Salvar temporada").click();await confirm();
  await page.goto("/admin/obras");await page.getByRole("link").filter({has:page.getByRole("heading",{name:"Obra sintética",exact:true})}).click();
  await button(page,"Editar obra").click();await page.getByLabel("Publicação").selectOption("Publicada");
  await button(page,"Salvar obra").click();await confirm();
  await open(page,"/buscar");await button(page,"Obra sintética").click();await button(page,"Ver ficha").click();
  await expect(page.locator(".episodeGrid button")).toHaveCount(3);
});

test("vigência de oferta preserva contrato e bloqueia planos futuros",async({page})=>{
  await page.goto("/admin/comercial");
  await page.getByLabel("Preço para novas assinaturas").fill("11.90");
  await button(page,"Nova versão").click();await page.getByLabel("Motivo").fill("Revisão de exemplo");
  await button(page,"Confirmar").click();
  await expect(page.getByText(/v2 · R\$ 11,90/)).toBeVisible();
  await open(page,"/conta/planos");
  await expect(page.getByRole("heading",{name:"Single · R$ 11,90"})).toBeVisible();
  await expect(button(page,"Indisponível")).toHaveCount(3);
  await expect(button(page,"Indisponível").first()).toBeDisabled();
  await open(page,"/conta/assinatura");
  await expect(page.getByText("R$ 9,90 por mês")).toBeVisible();
});
test("fila em lote, falha, reprocessamento, revisão e mídia publicada",async({page})=>{
  test.setTimeout(60000);
  async function confirm(){
    await page.getByLabel("Motivo").fill("Homologação de mídia sintética");
    await button(page,"Confirmar").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await page.goto("/admin/obras/quando-floresce/episodios");
  const duplicate={name:"E01.mp4",mimeType:"video/mp4",buffer:Buffer.from("fixture")};
  await page.getByLabel("Arquivos de vídeo").setInputFiles([duplicate,{...duplicate,name:"e01.mp4"}]);
  await button(page,"Salvar temporada").click();
  await expect(page.getByText(/Arquivo duplicado/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByLabel("Arquivos de vídeo").setInputFiles({name:"Flores do teste.mp4",mimeType:"video/mp4",buffer:Buffer.from("fixture")});
  await button(page,"Salvar temporada").click();await confirm();
  await page.goto("/admin/ingestao");
  const job=page.locator(".m-box").filter({has:page.getByRole("heading",{name:"Flores do teste.mp4"})});
  await job.getByText("Simular falha").click();await confirm();
  await job.getByText("Tentar novamente").click();await confirm();
  await expect(job.getByText(/tentativa 2/)).toBeVisible();
  await expect(job.getByText("Aprovar mídia")).toBeVisible({timeout:20000});
  await job.getByText("Aprovar mídia").click();await confirm();
  await open(page,"/obra/quando-floresce");await button(page,"Temporada 1").click();
  await page.getByRole("button",{name:/Temporada 3/}).click();
  await expect(button(page,"Flores do teste")).toBeVisible();
});
test("comentários, extras e controle de mídia com a janela estreita",async({page})=>{
  await page.setViewportSize({width:320,height:640});
  await open(page,"/assistir/quando-floresce/t1e1");
  await button(page,"Comentários").click();
  await page.getByLabel("Comentário",{exact:true}).fill("Meu ponto de teste");
  await button(page,"Adicionar").click();await page.getByText(/Meu ponto de teste/).click();
  await button(page,"Extras").click();await page.getByText("Pergunte à HANA").click();
  await page.getByText("Qual é a história?").click();await expect(page.getByText(/De volta a Seul/)).toBeVisible();
  await button(page,"Fechar").click();
  await button(page,"Voltar 10 segundos").click();
  await expect.poll(()=>page.locator("video").evaluate((v:HTMLVideoElement)=>v.currentTime)).toBe(0);
});

test("parallax mantém os controles fixos e acompanha página, prateleira e mouse", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "/");
  const hero = page.locator(".vhero");
  const art = hero.locator(".vart");
  await page.mouse.move(5, 5);
  const initial = await art.evaluate(el => getComputedStyle(el).transform);
  const box = await hero.boundingBox();
  await page.mouse.move(box!.x + box!.width * .8, box!.y + box!.height * .2);
  await expect(hero).toHaveAttribute("data-art-hover", "");
  await expect.poll(() => art.evaluate(el => getComputedStyle(el).transform)).not.toBe(initial);
  expect(await hero.boundingBox()).toEqual(box);
  const cover = page.locator(".vface").first();
  const before = await cover.evaluate(el => el.style.getPropertyValue("--hana-base-y"));
  await page.evaluate(() => window.scrollBy(0, 250));
  await expect.poll(() => cover.evaluate(el => el.style.getPropertyValue("--hana-base-y"))).not.toBe(before);
  const row = page.locator(".vtrack").filter({ has: page.locator(".vtile:nth-child(7)") }).first();
  await row.scrollIntoViewIfNeeded();
  const scrollingCover = row.locator(".vface").nth(2);
  const horizontal = await scrollingCover.evaluate(el => el.style.getPropertyValue("--hana-base-x"));
  await row.evaluate(el => el.scrollLeft += 180);
  await expect.poll(() => scrollingCover.evaluate(el => el.style.getPropertyValue("--hana-base-x"))).not.toBe(horizontal);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => art.evaluate(el => getComputedStyle(el).transform)).toBe("none");
  await expect(hero).not.toHaveAttribute("data-art-hover", "");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(() => art.evaluate(el => getComputedStyle(el).transform)).not.toBe("none");
});

test("gravação em outra aba preserva a obra e a auditoria",async({page,context})=>{
  const other=await context.newPage();
  await page.goto("/admin/obras/quando-floresce");
  await other.goto("/admin/usuarios");
  await expect(other.getByText("USR-01 · 2 sessões")).toBeVisible();
  await button(page,"Editar obra").click();
  await page.getByLabel("Título").fill("Versão mantida");
  await button(page,"Salvar obra").click();
  await page.getByLabel("Motivo").fill("Ajuste editorial");
  await button(page,"Confirmar").click();
  await expect(page.getByRole("heading",{name:"Versão mantida",exact:true})).toBeVisible();
  await button(other,"Encerrar sessões").first().click();
  await other.getByLabel("Motivo").fill("Teste concorrente");
  await button(other,"Confirmar").click();
  await expect(other.getByText(/Outra aba alterou/)).toBeVisible();
  await expect(other.getByText("USR-01 · 2 sessões")).toBeVisible();
  await other.goto("/admin/operacao");
  await expect(other.getByText("Ajuste editorial")).toBeVisible();
  await expect(other.getByText("Teste concorrente")).toHaveCount(0);
});


test("conflito entre abas mantém o rascunho editorial aberto",async({page,context})=>{
  const other=await context.newPage();
  for(const tab of [page,other]){
    await tab.goto("/admin/obras/quando-floresce");
    await button(tab,"Editar obra").click();
  }
  await page.getByLabel("Título",{exact:true}).fill("Rascunho preservado");
  await other.getByLabel("Título",{exact:true}).fill("Título salvo na outra aba");
  await button(other,"Salvar obra").click();
  await other.getByLabel("Motivo",{exact:true}).fill("Alteração concorrente");
  await button(other,"Confirmar").click();
  await expect(other.getByRole("heading",{name:"Título salvo na outra aba",exact:true})).toBeVisible();
  await button(page,"Salvar obra").click();
  await page.getByLabel("Motivo",{exact:true}).fill("Meu rascunho");
  await button(page,"Confirmar").click();
  await expect(page.getByText(/Outra aba alterou os dados/)).toBeVisible();
  await expect(page.getByRole("dialog",{name:"Ficha editorial",exact:true})).toBeVisible();
  await expect(page.getByLabel("Título",{exact:true})).toHaveValue("Rascunho preservado");
  await other.reload();
  await expect(other.getByRole("heading",{name:"Título salvo na outra aba",exact:true})).toBeVisible();
});
