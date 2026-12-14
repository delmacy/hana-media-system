"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { classifyMediaError, formatPlaybackTime, initialPlaybackState, playbackReducer } from "@hana/ui/playback";

const errorCopy = {
  access: "A autorização de acesso não foi concedida.",
  network: "A conexão com o arquivo falhou.",
  format: "O navegador não conseguiu decodificar este formato.",
  unknown: "Não foi possível carregar a mídia.",
} as const;

export function UniversalPlayer() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [sample, setSample] = useState<"synthetic" | "sintel">("synthetic");
  const [state, dispatch] = useReducer(playbackReducer, initialPlaybackState);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const togglePlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || state.locked || state.error) return;
    if (video.paused) void video.play().catch(() => dispatch({ type: "error", error: "network" }));
    else video.pause();
  }, [state.error, state.locked]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = state.playbackRate;
  }, [state.playbackRate]);

  useEffect(() => {
    const track = videoRef.current?.textTracks[0];
    if (track) track.mode = captionsEnabled ? "showing" : "disabled";
  }, [captionsEnabled]);

  function seekBy(offset: number) {
    if (state.locked || !videoRef.current) return;
    const time = Math.min(state.duration, Math.max(0, videoRef.current.currentTime + offset));
    videoRef.current.currentTime = time;
    dispatch({ type: "seek", time });
    setAnnouncement(`${offset < 0 ? "Voltando" : "Avançando"} para ${formatPlaybackTime(time)}`);
  }

  async function toggleFullscreen() {
    const player = videoRef.current?.parentElement;
    if (!player) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (player.requestFullscreen) await player.requestFullscreen();
  }

  function retry() {
    dispatch({ type: "retry" });
    videoRef.current?.load();
  }

  function changeSample(next: "synthetic" | "sintel") {
    setSample(next);
    setCaptionsEnabled(false);
    dispatch({ type: "time", currentTime: 0, duration: 0 });
    dispatch({ type: "retry" });
  }

  const sampleTitle = sample === "sintel" ? "Sintel — curta de animação (15 min)" : "Fixture sintético (5 s)";
  const videoUrl = `/api/dev/player-fixture?asset=${sample === "sintel" ? "sintel" : "video"}`;

  return <main className="hana-player-page">
    <a className="hana-player-back" href="/dev/home">← Voltar à Home de desenvolvimento</a>
    <p className="hana-player-eyebrow">PG-004 · PRÉVIA LOCAL DE DESENVOLVIMENTO</p>
    <h1>Player Universal</h1>
    <p className="hana-player-disclaimer">Esta tela é uma bancada local de teste. Ela não representa catálogo, direitos ou acesso premium.</p>
    <section className="hana-player__sample-picker" aria-label="Amostras locais de reprodução">
      <label htmlFor="hana-player-sample">Amostra de vídeo</label>
      <select id="hana-player-sample" value={sample} onChange={(event) => changeSample(event.currentTarget.value as "synthetic" | "sintel")}>
        <option value="synthetic">Fixture sintético · 5 segundos</option>
        <option value="sintel">Sintel · curta licenciada · 15 minutos</option>
      </select>
      {sample === "sintel"
        ? <p>Sintel © Blender Foundation · CC BY 3.0. Amostra local opcional: <code>.local/media/samples/sintel/</code>. A legenda sintética não se aplica a este vídeo.</p>
        : <p>Fixture sintético do repositório, usado para validar os controles sem depender de mídia externa.</p>}
    </section>
    <div className={`hana-player-layout${state.mode === "pure" ? " is-pure" : ""}`}>
      <section className="hana-player" aria-label="Reprodutor de vídeo">
        <div className="hana-player__viewport" onClick={(event) => {
          if ((event.target as HTMLElement).closest("button,input")) return;
          dispatch({ type: "set-mode", mode: state.mode === "pure" ? "controls" : "pure" });
        }} onDoubleClick={(event) => {
          if ((event.target as HTMLElement).closest("button,input")) return;
          const rect = event.currentTarget.getBoundingClientRect();
          seekBy(event.clientX < rect.left + rect.width / 2 ? -10 : 10);
        }}>
          <video
            key={sample}
            ref={videoRef}
            className="hana-player__video"
            playsInline
            preload="metadata"
            aria-label={sample === "sintel" ? sampleTitle : "Amostra de vídeo sintético de teste"}
            onLoadedMetadata={(event) => dispatch({ type: "time", duration: event.currentTarget.duration, currentTime: event.currentTarget.currentTime })}
            onTimeUpdate={(event) => dispatch({ type: "time", currentTime: event.currentTarget.currentTime, duration: event.currentTarget.duration })}
            onPlay={() => dispatch({ type: "playing", paused: false })}
            onPause={() => dispatch({ type: "playing", paused: true })}
            onWaiting={() => dispatch({ type: "buffering", buffering: true })}
            onCanPlay={() => dispatch({ type: "buffering", buffering: false })}
            onError={(event) => dispatch({ type: "error", error: classifyMediaError(event.currentTarget.error?.code ?? 0) })}
          >
            <source src={videoUrl} type="video/mp4" />
            {sample === "synthetic" && <track kind="captions" src="/api/dev/player-fixture?asset=captions" srcLang="pt-BR" label="Português" />}
            Seu navegador não oferece suporte a vídeo HTML5.
          </video>
          {state.mode !== "pure" && <div className="hana-player__controls" aria-label="Controles de reprodução">
            <div className="hana-player__transport">
              <button type="button" onClick={togglePlayback} disabled={state.locked || Boolean(state.error)} aria-label={state.paused ? "Reproduzir" : "Pausar"}>{state.paused ? "▶" : "Ⅱ"}</button>
              <button type="button" onClick={() => seekBy(-10)} disabled={state.locked || state.duration <= 0} aria-label="Voltar 10 segundos">−10s</button>
              <button type="button" onClick={() => seekBy(10)} disabled={state.locked || state.duration <= 0} aria-label="Avançar 10 segundos">+10s</button>
              <span aria-label="Tempo atual e duração">{formatPlaybackTime(state.currentTime)} / {formatPlaybackTime(state.duration)}</span>
              <button type="button" onClick={() => void toggleFullscreen()} aria-label="Alternar tela cheia">⛶</button>
              <button type="button" onClick={() => dispatch({ type: "toggle-lock" })} aria-pressed={state.locked} aria-label={state.locked ? "Desbloquear controles" : "Bloquear controles"}>{state.locked ? "🔒" : "🔓"}</button>
            </div>
            <label className="hana-player__seek">Buscar
              <input aria-label="Posição da reprodução" type="range" min="0" max={Math.max(0, state.duration)} step="0.1" value={Math.min(state.currentTime, state.duration || 0)} disabled={state.locked || state.duration <= 0} onChange={(event) => {
                const time = Number(event.currentTarget.value);
                if (videoRef.current) videoRef.current.currentTime = time;
                dispatch({ type: "seek", time });
              }} />
            </label>
            {state.error && <div className="hana-player__error" role="alert"><p>{errorCopy[state.error]}</p><button type="button" onClick={retry}>Tentar novamente</button></div>}
            {state.buffering && !state.error && <p className="hana-player__buffering" role="status">Carregando mídia…</p>}
          </div>}
          {state.mode === "pure" && <button className="hana-player__pure-toggle" type="button" onClick={() => dispatch({ type: "set-mode", mode: "controls" })}>Mostrar controles</button>}
          {state.mode === "pure" && state.error && <div className="hana-player__error" role="alert"><p>{errorCopy[state.error]}</p><button type="button" onClick={retry}>Tentar novamente</button></div>}
          {state.mode === "pure" && state.buffering && !state.error && <p className="hana-player__pure-status" role="status">Carregando mídia…</p>}
        </div>
        <p className="hana-player__caption">{sample === "sintel" ? "Amostra longa CC BY 3.0 · servida do disco local · sem conexão a provedor" : "Mídia local sintética · sem acesso a serviços externos"}</p>
      </section>
      {state.mode === "contextual" && <aside className="hana-player__panel" aria-label="Configurações e playlist">
        <h2>Configurações</h2>
        <label>Velocidade
          <select value={state.playbackRate} onChange={(event) => dispatch({ type: "set-rate", rate: Number(event.currentTarget.value) })}>
            {[0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
          </select>
        </label>
        <label className="hana-player__check"><input type="checkbox" checked={captionsEnabled} disabled={sample === "sintel"} onChange={(event) => setCaptionsEnabled(event.currentTarget.checked)} /> Legendas em português</label>
        {sample === "sintel" && <small>Sem legenda para esta amostra.</small>}
        <label>Próximo episódio
          <input type="checkbox" checked={state.autoNext} disabled onChange={(event) => dispatch({ type: "set-auto-next", enabled: event.currentTarget.checked, hasNext: false })} />
          <small>Indisponível: esta prévia de desenvolvimento contém uma única amostra.</small>
        </label>
        <h2>Playlist</h2>
        <ol className="hana-player__playlist"><li aria-current="true"><span>01</span><span>{sampleTitle}</span><span>{sample === "sintel" ? "14:48" : "00:05"}</span></li></ol>
      </aside>}
    </div>
    <div className="hana-player__footer">
      <button type="button" aria-pressed={state.mode === "pure"} onClick={() => dispatch({ type: "set-mode", mode: state.mode === "pure" ? "controls" : "pure" })}>Modo puro</button>
      <button type="button" aria-pressed={state.mode === "controls"} onClick={() => dispatch({ type: "set-mode", mode: "controls" })}>Controles</button>
      <button type="button" aria-pressed={state.mode === "contextual"} onClick={() => dispatch({ type: "set-mode", mode: state.mode === "contextual" ? "controls" : "contextual" })}>Modo contextual</button>
    </div>
    <p className="hana-sr-only" aria-live="polite">{announcement}</p>
  </main>;
}
