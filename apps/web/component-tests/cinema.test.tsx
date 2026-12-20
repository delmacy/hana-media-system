import { describe,it,expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import { Inventory } from "../features/cinema/admin/inventory";
import { Meta } from "../features/cinema/ui";
import { demoWorks } from "../features/cinema/demo";
import { ids, matches, safeDestination, resolve, pathFor, artworkOffset } from "../features/cinema/model";
import { mediaState, seed, project, validWindow } from "../features/cinema/admin/desk";
import { effectivePrice, visible } from "../features/cinema/publication";

const works=demoWorks();
describe("Cinema",()=>{
  it("usa o mesmo bloco de metadados",()=>{
    render(<Meta w={works[0]}/>);
    expect(screen.getByText(/Coreia · Romance/)).toBeTruthy();
  });
  it("26 destinos únicos e reversíveis",()=>{
    expect(new Set(ids).size).toBe(26);
    for(const id of ids)expect(resolve(pathFor(id,works[0]).split("?")[0].slice(1).split("/").filter(Boolean))).toBe(id);
  });
  it("recusa destinos externos e administrativos",()=>{
    for(const s of ["//example.invalid","/admin","javascript:alert(1)","/obra/a/../admin","/obra/%2f"])expect(safeDestination(s)).toBe("/");
    expect(safeDestination("/assistir/a/t1e1")).toBe("/assistir/a/t1e1");
  });
  it("busca combina gênero, país, título e elenco",()=>{
    expect(matches(works[0],"romance HAN coreia floresce")).toBe(true);
    expect(matches(works[1],"romance HAN coreia floresce")).toBe(false);
  });
  it("inércia exclusiva de Novidades e redução de movimento",()=>{
    expect(artworkOffset(.5,20,false,false)).toBe(4);
    expect(artworkOffset(.5,20,true,false)).toBeGreaterThan(4);
    expect(artworkOffset(.5,20,true,true)).toBe(0);
  });
  it("publicação começa no instante inicial e termina antes do limite",()=>{
    const data=seed(works);
    data.items[0]={...data.items[0],from:1000,until:1001};
    data.items[1].state="Arquivada";data.items[2].state="Rascunho";data.items[3].state="Oculta";
    const {entries}=project(data);
    expect(entries.length).toBe(6);
    expect(visible(entries,999)).toHaveLength(5);
    expect(visible(entries,1000)).toHaveLength(6);
    expect(visible(entries,1001)).toHaveLength(5);
    expect(validWindow({...data.items[0],until:1})).toBe(false);
  });
  it("liberação progressiva atravessa a temporada preservando o acervo",()=>{
    const entries=[{work:works[0],from:1,intervalDays:1}];
    expect(visible(entries,1)[0].seasons[0].episodes).toHaveLength(1);
    expect(visible(entries,1+8*86400000)[0].seasons[1].episodes).toHaveLength(1);
    expect(works[0].seasons[1].episodes).toHaveLength(4);
  });
  it("fila segura mídia até a aprovação e preserva a ordem",()=>{
    const data=seed(works);
    const job={workId:works[0].id,episodeId:"t1e1",name:"Primeiro",status:"Na fila",start:100};
    data.queue.push(job);
    expect(mediaState(job,99).label).toBe("Na fila");
    expect(mediaState(job,4100)).toEqual({label:"Enviando",percent:50});
    expect(mediaState({...job,paused:4000},9000).label).toBe("Pausado");
    expect(mediaState(job,8100).label).toBe("Processando");
    expect(mediaState(job,13100).label).toBe("Pronto para revisão");
    expect(project(data).entries[0].work.seasons[0].episodes[0].id).toBe("t1e2");
    job.status="Concluído";
    expect(project(data).entries[0].work.seasons[0].episodes[0].id).toBe("t1e1");
  });
  it("oferta futura não substitui o preço de lançamento antes da vigência",()=>{
    const prices=[{start:100,cents:1190},{start:0,cents:990}];
    expect(effectivePrice(prices,99).cents).toBe(990);
    expect(effectivePrice(prices,100).cents).toBe(1190);
    expect(prices[0].start).toBe(100);
  });
});

describe("Acervo editorial",()=>{
  it("inclui todos os estados, filtra por código e ordena sem mudar a curadoria",()=>{
    const {items}=seed(works.slice(0,4));
    items[1].state="Oculta";items[2].state="Arquivada";items[3].state="Rascunho";
    const order=items.map(r=>r.work.slug);
    const view=render(<Inventory items={items}/>);
    const links=()=>view.getAllByRole("link").map(a=>a.getAttribute("href"));
    expect(links()).toHaveLength(4);
    fireEvent.change(view.getByLabelText("Ordenar por"),{target:{value:"year"}});
    expect(links()[0]).toBe("/admin/obras/quando-floresce");
    expect(items.map(r=>r.work.slug)).toEqual(order);
    for(const item of items){
      fireEvent.change(view.getByLabelText("Publicação"),{target:{value:item.state}});
      expect(links()).toEqual(["/admin/obras/"+item.work.slug]);
    }
    fireEvent.click(view.getByText("Limpar filtros"));
    fireEvent.change(view.getByLabelText("Buscar obra"),{target:{value:"ceu-de-inverno YUKI 2024"}});
    expect(links()).toEqual(["/admin/obras/ceu-de-inverno"]);
    view.unmount();
  });
  it("pagina homônimos e volta à página inicial ao refinar a busca",()=>{
    const {items}=seed(Array.from({length:26},(_,n)=>({...works[0],id:"id-"+n,slug:"obra-"+n,film:n===0})));
    const view=render(<Inventory items={items}/>);
    expect(view.getAllByRole("link")).toHaveLength(25);
    fireEvent.click(view.getByText("Próxima"));
    expect(view.getByRole("link").getAttribute("href")).toBe("/admin/obras/obra-25");
    fireEvent.change(view.getByLabelText("Formato"),{target:{value:"Filme"}});
    expect(view.getByRole("link").getAttribute("href")).toBe("/admin/obras/obra-0");
    expect(view.queryByText("Próxima")).toBeNull();
    view.unmount();
  });
});

describe("Estabilização da auditoria",()=>{
  it("não antecipa episódio nem temporada após falha",()=>{
    const data=seed([works[0]]);
    Object.assign(data.items[0],{from:1,intervalDays:1});
    data.queue.push({name:"Falha",workId:works[0].id,episodeId:"t1e1",status:"Falha"});
    const {entries}=project(data);
    expect(visible(entries,1)[0].seasons).toHaveLength(0);
    expect(visible(entries,86400001)[0].seasons[0].episodes.map(e=>e.id)).toEqual(["t1e2"]);
    expect(visible(entries,7*86400000+1)[0].seasons).toHaveLength(1);
    expect(visible(entries,8*86400000+1)[0].seasons[1].episodes[0].id).toBe("t2e1");
    for(const intervalDays of [-1,0.5,366])expect(validWindow({...data.items[0],intervalDays})).toBe(false);
  });
  it("retorna a nomes acentuados e rejeita caminhos inválidos",()=>{
    const target=pathFor(4,{...works[0],slug:"céu.inverno"});
    expect(safeDestination(target)).toBe(target);
    for(const url of ["/obra/..","/obra/%2e%2e","/assistir/a/%2F","/obra/%","/obra/a?x=1"])expect(safeDestination(url)).toBe("/");
  });
});
