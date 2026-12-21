"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { classifyMediaError, formatPlaybackTime, initialPlaybackState, playbackReducer } from "@hana/ui/playback";
import { EpisodePlaylist } from "./components/episode-playlist";
import { PlayerControlsOverlay } from "./components/player-controls-overlay";

const errorCopy = {
  access: "A autorização de acesso não foi concedida.",
  network: "A conexão com o arquivo falhou.",
  format: "O navegador não conseguiu decodificar este formato.",
  unknown: "Não foi possível carregar a mídia.",
} as const;

export function UniversalPlayer() {
  const [sample, setSample] = useState<"synthetic" | "sintel">("synthetic");
  return <SamplePlayer key={sample} sample={sample} setSample={setSample} />;
}

function SamplePlayer({ sample, setSample }: { sample: "synthetic" | "sintel"; setSample: (id: "synthetic" | "sintel") => void }) {
  const licensed = sample === "sintel";
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, dispatch] = useReducer(playbackReducer, initialPlaybackState);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(true);
  const [volume, setVolume] = useState(1);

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

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume;
  }, [volume]);

  function seekBy(offset: number) {
    if (state.locked || !videoRef.current) return;
    const time = Math.min(state.duration, Math.max(0, videoRef.current.currentTime + offset));
    videoRef.current.currentTime = time;
    dispatch({ type: "seek", time });
    setAnnouncement(`${offset < 0 ? "Voltando" : "Avançando"} para ${formatPlaybackTime(time)}`);
  }

  function seekTo(time: number) {
    if (state.locked) return;
    if (videoRef.current) videoRef.current.currentTime = time;
    dispatch({ type: "seek", time });
  }

  async function toggleFullscreen() {
    const player = videoRef.current?.closest(".hana-player__viewport");
    if (!player) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (player.requestFullscreen) await player.requestFullscreen();
  }

  function retry() {
    dispatch({ type: "retry" });
    videoRef.current?.load();
  }

  return <main className="hana-player-page" data-pg4>
    <a className="hana-player-back" href="/dev/home">← Voltar à Home de desenvolvimento</a>
    <p className="hana-player-eyebrow">PG-004 · PRÉVIA LOCAL DE DESENVOLVIMENTO</p>
    <h1>Player Universal</h1>
    <p className="hana-player-disclaimer">Amostras locais de desenvolvimento. Esta tela não representa catálogo, direitos ou acesso premium.</p>
    <section className="hana-player__sample-picker" aria-label="Amostras locais de reprodução">
      <label htmlFor="hana-player-sample">Amostra de vídeo</label>
      <select id="hana-player-sample" value={sample} disabled={state.locked} onChange={(event) => setSample(event.currentTarget.value as "synthetic" | "sintel")}>
        <option value="synthetic">Fixture sintético · 5 segundos</option>
        <option value="sintel">Sintel · curta licenciada · 15 minutos</option>
      </select>
      {sample === "sintel"
        ? <p>Sintel © Blender Foundation · CC BY 3.0. Amostra local opcional: <code>.local/media/samples/sintel/</code>. A legenda sintética não se aplica a este vídeo.</p>
        : <p>Fixture sintético do repositório, usado para validar os controles sem depender de mídia externa.</p>}
    </section>
    <div className={`hana-player-layout${state.mode === "pure" ? " is-pure" : ""}${state.mode === "contextual" && playlistOpen ? " has-playlist" : ""}`}>
      <section className="hana-player" aria-label="Reprodutor de vídeo">
        <div className="hana-player__viewport" onClick={(event) => {
          if (state.locked || (event.target as HTMLElement).closest("button,input,a,select")) return;
          dispatch({ type: "set-mode", mode: state.mode === "pure" ? "controls" : "pure" });
        }} onDoubleClick={(event) => {
          if (state.locked || (event.target as HTMLElement).closest("button,input,a,select")) return;
          const rect = event.currentTarget.getBoundingClientRect();
          seekBy(event.clientX < rect.left + rect.width / 2 ? -10 : 10);
        }}>
          <video
            ref={videoRef}
            className="hana-player__video"
            playsInline
            preload="metadata"
            aria-label={licensed ? "Sintel — curta de animação (15 min)" : "Amostra de vídeo sintético de teste"}
            onLoadedMetadata={(event) => dispatch({ type: "time", duration: event.currentTarget.duration, currentTime: event.currentTarget.currentTime })}
            onTimeUpdate={(event) => dispatch({ type: "time", currentTime: event.currentTarget.currentTime, duration: event.currentTarget.duration })}
            onPlay={() => dispatch({ type: "playing", paused: false })}
            onPause={() => dispatch({ type: "playing", paused: true })}
            onWaiting={() => dispatch({ type: "buffering", buffering: true })}
            onCanPlay={() => dispatch({ type: "buffering", buffering: false })}
            onError={(event) => dispatch({ type: "error", error: classifyMediaError(event.currentTarget.error?.code ?? 0) })}
          >
            <source src={licensed ? "/api/dev/player-fixture?asset=sintel" : "/api/dev/player-fixture?asset=video"} type="video/mp4" />
            {!licensed && <track kind="captions" src="/api/dev/player-fixture?asset=captions" srcLang="pt-BR" label="Português" />}
            Seu navegador não oferece suporte a vídeo HTML5.
          </video>
          {state.mode !== "pure" && <PlayerControlsOverlay
            state={state}
            settingsOpen={settingsOpen}
            playlistOpen={playlistOpen}
            captionsAvailable={!licensed}
            captionsEnabled={captionsEnabled}
            volume={volume}
            errorMessage={state.error ? errorCopy[state.error] : null}
            buffering={state.buffering}
            onPlaybackToggle={togglePlayback}
            onSeekBy={seekBy}
            onSeekTo={seekTo}
            onLockToggle={() => { dispatch({ type: "toggle-lock" }); if (!state.locked) setSettingsOpen(false); }}
            onFullscreenToggle={() => void toggleFullscreen()}
            onSettingsToggle={() => setSettingsOpen((open) => !open)}
            onSettingsClose={() => setSettingsOpen(false)}
            onPlaylistToggle={() => setPlaylistOpen((open) => !open)}
            onCaptionsToggle={() => setCaptionsEnabled((enabled) => !enabled)}
            onVolumeChange={setVolume}
            onPlaybackRateChange={(rate) => dispatch({ type: "set-rate", rate })}
            onRetry={retry}
          />}
          {state.mode === "pure" && <button className="hana-player__pure-toggle" type="button" onClick={() => dispatch({ type: "set-mode", mode: "controls" })}>Mostrar controles</button>}
          {state.mode === "pure" && state.error && <div className="hana-player__error" role="alert"><p>{errorCopy[state.error]}</p><button type="button" onClick={retry}>Tentar novamente</button></div>}
          {state.mode === "pure" && state.buffering && !state.error && <p className="hana-player__pure-status" role="status">Carregando mídia…</p>}
        </div>
        <p className="hana-player__caption">{licensed ? "Amostra local licenciada · CC BY 3.0" : "Mídia local sintética · sem acesso a serviços externos"}</p>
      </section>
      {state.mode === "contextual" && playlistOpen && <EpisodePlaylist licensed={licensed} autoNext={state.autoNext} onAutoNextChange={(enabled) => dispatch({ type: "set-auto-next", enabled, hasNext: false })} />}
    </div>
    <div className="hana-player__footer">
      <button type="button" aria-pressed={state.mode === "pure"} onClick={() => dispatch({ type: "set-mode", mode: state.mode === "pure" ? "controls" : "pure" })}>Modo puro</button>
      <button type="button" aria-pressed={state.mode === "controls"} onClick={() => dispatch({ type: "set-mode", mode: "controls" })}>Controles</button>
      <button type="button" aria-pressed={state.mode === "contextual"} onClick={() => dispatch({ type: "set-mode", mode: state.mode === "contextual" ? "controls" : "contextual" })}>Modo contextual</button>
    </div>
    <p className="hana-sr-only" aria-live="polite">{announcement}</p>
  </main>;
}
