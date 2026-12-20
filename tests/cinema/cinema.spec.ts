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
    if(i===2)await expect(page.getByRole("list",{name:"Lista de obras"}).getByRole("link")).toHaveCount(9);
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
  await button(page,"Confirmar").click();await expect(page.locator(".vhero h1")).toHaveText("Flor de teste");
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
  await page.getByRole("dialog",{name:"Ficha editorial"}).getByRole("textbox",{name:"Título",exact:true}).fill("Obra sintética");
  await button(page,"Salvar obra").click();await confirm();
  await open(page,"/buscar");await expect(button(page,"Obra sintética")).toHaveCount(0);
  await page.goto("/admin/obras");
  await page.getByLabel("Publicação").selectOption("Rascunho");
  await expect(page.locator(".inventory").getByRole("status")).toHaveText("1 de 10 obras");
  await page.getByRole("link",{name:/Obra sintética/}).click();
  await expect(page.locator(".vhero h1")).toHaveText("Obra sintética");
  await page.getByRole("link",{name:"Gerir episódios"}).click();
  await page.getByLabel("Quantidade de episódios").fill("3");await button(page,"Salvar temporada").click();await confirm();
  await page.goto("/admin/obras");
  await page.getByRole("link",{name:/Obra sintética/}).click();
  await expect(page.getByText("Temporada 1 · 3 episódios")).toBeVisible();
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

test("gestão exclusiva pelo acervo, mesmo com histórico antigo no navegador",async({page})=>{
  await page.addInitScript(()=>{
    const history={"quando-floresce":{episode:"t1e1",percent:32,at:1}};
    localStorage.setItem("hana.preview.viewer.v1.editor",JSON.stringify({history,saved:["quando-floresce"]}));
  });
  await page.goto("/admin");
  await expect(page.getByRole("heading",{name:"Central"})).toBeVisible();
  await expect(page.locator('a[href^="/admin/obras/"]')).toHaveCount(0);
  await page.getByRole("navigation",{name:"Navegação editorial"}).getByRole("link",{name:"Acervo"}).click();
  const list=page.getByRole("list",{name:"Lista de obras"});
  await expect(list.getByRole("link")).toHaveCount(9);
  const noViewing=async()=>{
    await expect(page.locator('a:not([href^="/admin"]),video,.shelf,.vline,progress')).toHaveCount(0);
    await expect(page.getByRole("button",{name:/Continuar|Minha lista|Assistir|Remover da lista/})).toHaveCount(0);
    await expect(page.getByText("Continuar assistindo")).toHaveCount(0);
  };
  await noViewing();
  await expect(button(page,"Editar obra")).toHaveCount(0);
  await page.getByLabel("Buscar obra").fill("ceu inverno");
  await page.getByLabel("País").selectOption("Coreia");
  await expect(page.getByText("Nenhuma obra encontrada.")).toBeVisible();
  await page.getByLabel("País").selectOption("Japão");
  await page.getByLabel("Gênero").selectOption("Romance");
  await expect(list.getByRole("link")).toHaveCount(1);
  await page.setViewportSize({width:320,height:680});
  await expect(list.getByRole("link")).toBeVisible();
  expect(await list.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().right<=innerWidth)).toBe(true);
  await list.getByRole("link",{name:/Céu de Inverno/}).click();
  await expect(page.locator(".vhero h1")).toHaveText("Céu de Inverno");
  await expect(button(page,"Editar obra")).toBeVisible();
  await noViewing();
  await page.getByRole("link",{name:"Gerir episódios"}).click();
  await expect(page).toHaveURL(/\/admin\/obras\/ceu-de-inverno\/episodios$/);
  await expect(page.getByRole("heading",{name:"Céu de Inverno"})).toBeVisible();
  await page.getByRole("link",{name:"Voltar à ficha"}).click();
  await expect(page.locator(".vhero h1")).toHaveText("Céu de Inverno");
  await open(page,"/");
  const resume=page.getByRole("region",{name:"Continuar assistindo"});
  await resume.getByRole("button",{name:"Quando Floresce",exact:true}).click();
  const continueButton=page.getByRole("dialog").getByRole("button",{name:"Continuar",exact:true});
  await expect(continueButton).toBeVisible();
  await expect(button(page,"Editar obra")).toHaveCount(0);
  await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
  await continueButton.click();
  await expect(page).toHaveURL(/\/assistir\/quando-floresce\/t1e1/);
  await expect(page.locator("video")).toBeVisible();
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
  await expect(page.locator(".vhero h1")).toHaveText("Versão mantida");
  await button(other,"Encerrar sessões").first().click();
  await other.getByLabel("Motivo").fill("Teste concorrente");
  await button(other,"Confirmar").click();
  await expect(other.getByText(/Outra aba alterou/)).toBeVisible();
  await expect(other.getByText("USR-01 · 2 sessões")).toBeVisible();
  await other.goto("/admin/operacao");
  await expect(other.getByText("Ajuste editorial")).toBeVisible();
  await expect(other.getByText("Teste concorrente")).toHaveCount(0);
});
