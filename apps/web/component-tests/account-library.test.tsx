import {afterEach,describe,expect,it,vi} from "vitest";
import {createWriter,type Playback} from "../features/account-library/sync";
import {isOperation} from "../features/account-library/types";
import {validKeys} from "../features/account-library/project";

const playback:Playback={
  workId:"11111111-1111-4111-8111-111111111111",episodeId:"22222222-2222-4222-8222-222222222222",
  settings:{autoplay:false,captions:true,speed:1,revision:1},
  access:{revision:4,positionMs:1200,durationMs:30000,source:"",expiresAt:"2030-01-01T00:00:00Z"}
};
const point=(positionMs:number)=>({positionMs,completed:false});
const reply=(revision:number)=>Response.json({revision});
afterEach(()=>{vi.unstubAllGlobals();});

describe("Progresso privado",()=>{
  it("não envia ao restaurar a posição, nem repete o mesmo ponto em pausa",async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(reply(5));
    vi.stubGlobal("fetch",fetcher);
    const writer=createWriter(playback,vi.fn());
    await writer.push(point(1200));
    expect(fetcher).not.toHaveBeenCalled();
    await writer.push(point(400));
    await writer.push(point(400));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({positionMs:400,revision:4,sequence:1});
  });
  it("preserva a última intenção durante uma gravação em trânsito",async()=>{
    let unlock!:(r:Response)=>void;
    const fetcher=vi.fn().mockReturnValueOnce(new Promise<Response>(resolve=>{unlock=resolve;})).mockResolvedValueOnce(reply(6));
    vi.stubGlobal("fetch",fetcher);
    const writer=createWriter(playback,vi.fn());
    const first=writer.push(point(20000));
    const middle=writer.push(point(18000));
    const last=writer.push(point(750));
    unlock(reply(5));
    expect(await Promise.all([first,middle,last])).toEqual([true,true,true]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toMatchObject({positionMs:750,revision:5,sequence:2});
  });
  it("reenvia o mesmo identificador quando se perde a resposta",async()=>{
    const fetcher=vi.fn().mockRejectedValueOnce(new TypeError("network")).mockResolvedValueOnce(reply(5));
    vi.stubGlobal("fetch",fetcher);
    const writer=createWriter(playback,vi.fn());
    expect(await writer.push(point(300))).toBe(true);
    expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
  });
  it.each([401,403,409])("não força nova gravação em erro %i",async status=>{
    const fetcher=vi.fn().mockResolvedValueOnce(new Response(null,{status}));
    vi.stubGlobal("fetch",fetcher);
    const fail=vi.fn();
    const writer=createWriter(playback,fail);
    expect(await writer.push(point(200))).toBe(false);
    expect(await writer.push(point(350))).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fail).toHaveBeenCalledOnce();
  });
  it("não permite escolher titular, horário ou duração no navegador",()=>{
    expect(isOperation("admin")).toBe(false);
    expect(isOperation("constructor")).toBe(false);
    expect(validKeys("favorite",{workId:playback.workId,saved:true,accountId:"x"})).toBe(false);
    const body={workId:playback.workId,episodeId:playback.episodeId,revision:1,positionMs:100,completed:false,eventId:"x",sequence:1};
    expect(validKeys("checkpoint",body)).toBe(true);
    expect(validKeys("checkpoint",{...body,durationMs:9999})).toBe(false);
    expect(validKeys("checkpoint",{...body,updatedAt:0})).toBe(false);
  });
});
