"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ArrowLeft, Captions, Check, ListVideo, LockKeyhole, LockKeyholeOpen, Maximize, Pause, Play, Settings2, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import { classifyMediaError, formatPlaybackTime, initialPlaybackState, playbackReducer } from "@hana/ui/playback";

const errorCopy = {
  access: "A autorização de acesso não foi concedida.",
  network: "A conexão com o arquivo falhou.",
  format: "O navegador não conseguiu decodificar este formato.",
  unknown: "Não foi possível carregar a mídia.",
} as const;

export function UniversalPlayer() {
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
    <p className="hana-player-disclaimer">Amostra sintética autoral. Esta tela não representa catálogo, direitos ou acesso premium.</p>
    <div className={`hana-player-layout${state.mode === "pure" ? " is-pure" : ""}${state.mode === "contextual" && playlistOpen ? " has-playlist" : ""}`}>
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
            ref={videoRef}
            className="hana-player__video"
            playsInline
            preload="metadata"
            aria-label="Amostra de vídeo sintético de teste"
            onLoadedMetadata={(event) => dispatch({ type: "time", duration: event.currentTarget.duration, currentTime: event.currentTarget.currentTime })}
            onTimeUpdate={(event) => dispatch({ type: "time", currentTime: event.currentTarget.currentTime, duration: event.currentTarget.duration })}
            onPlay={() => dispatch({ type: "playing", paused: false })}
            onPause={() => dispatch({ type: "playing", paused: true })}
            onWaiting={() => dispatch({ type: "buffering", buffering: true })}
            onCanPlay={() => dispatch({ type: "buffering", buffering: false })}
            onError={(event) => dispatch({ type: "error", error: classifyMediaError(event.currentTarget.error?.code ?? 0) })}
          >
            <source src="/api/dev/player-fixture?asset=video" type="video/mp4" />
            <track kind="captions" src="/api/dev/player-fixture?asset=captions" srcLang="pt-BR" label="Português" />
            Seu navegador não oferece suporte a vídeo HTML5.
          </video>
          {state.mode !== "pure" && <div className="hana-player__controls" aria-label="Controles de reprodução">
            <header className="hana-player__topbar pg4:flex pg4:items-center pg4:gap-2">
              <a className="hana-player__icon-button" href="/dev/home" aria-label="Voltar ao Hub"><ArrowLeft aria-hidden="true" /><span className="hana-sr-only">Voltar ao Hub</span></a>
              <div className="hana-player__media-title"><strong>Estação ao Luar</strong><span>Episódio 01 · amostra sintética</span></div>
              <button className="hana-player__icon-button" type="button" onClick={() => { dispatch({ type: "toggle-lock" }); if (!state.locked) setSettingsOpen(false); }} aria-pressed={state.locked} aria-label={state.locked ? "Desbloquear controles" : "Bloquear controles"} title={state.locked ? "Desbloquear controles" : "Bloquear controles"}>{state.locked ? <LockKeyhole aria-hidden="true" /> : <LockKeyholeOpen aria-hidden="true" />}</button>
            </header>
            {!state.locked && <div className="hana-player__center-controls" aria-label="Controles principais">
              <button className="hana-player__icon-button hana-player__skip" type="button" onClick={() => seekBy(-10)} disabled={state.duration <= 0} aria-label="Voltar 10 segundos" title="Voltar 10 segundos"><SkipBack aria-hidden="true" /><span>10</span></button>
              <button className="hana-player__icon-button hana-player__play" type="button" onClick={togglePlayback} disabled={Boolean(state.error)} aria-label={state.paused ? "Reproduzir" : "Pausar"} title={state.paused ? "Reproduzir" : "Pausar"}>{state.paused ? <Play aria-hidden="true" fill="currentColor" /> : <Pause aria-hidden="true" fill="currentColor" />}</button>
              <button className="hana-player__icon-button hana-player__skip" type="button" onClick={() => seekBy(10)} disabled={state.duration <= 0} aria-label="Avançar 10 segundos" title="Avançar 10 segundos"><SkipForward aria-hidden="true" /><span>10</span></button>
            </div>}
            {!state.locked && <div className="hana-player__bottom-controls">
            <div className="hana-player__seek-row"><span aria-label="Tempo atual e duração">{formatPlaybackTime(state.currentTime)} / {formatPlaybackTime(state.duration)}</span>
              <input aria-label="Posição da reprodução" type="range" min="0" max={Math.max(0, state.duration)} step="0.1" value={Math.min(state.currentTime, state.duration || 0)} disabled={state.locked || state.duration <= 0} onChange={(event) => {
                const time = Number(event.currentTarget.value);
                if (videoRef.current) videoRef.current.currentTime = time;
                dispatch({ type: "seek", time });
              }} />
            </div>
            <nav className="hana-player__toolbar" aria-label="Mais controles">
              <div className="hana-player__volume"><button className="hana-player__icon-button" type="button" aria-label={volume === 0 ? "Ativar volume" : "Silenciar"} title={volume === 0 ? "Ativar volume" : "Silenciar"} onClick={() => setVolume(volume === 0 ? 1 : 0)}>{volume === 0 ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}</button><input aria-label="Volume" type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => setVolume(Number(event.currentTarget.value))} /></div>
              <button className="hana-player__icon-button" type="button" aria-label={captionsEnabled ? "Desativar legendas" : "Ativar legendas"} title={captionsEnabled ? "Desativar legendas" : "Ativar legendas"} aria-pressed={captionsEnabled} onClick={() => setCaptionsEnabled((enabled) => !enabled)}><Captions aria-hidden="true" /></button>
              <button className="hana-player__icon-button" type="button" aria-expanded={settingsOpen} aria-label="Configurações de reprodução" title="Configurações de reprodução" onClick={() => setSettingsOpen((open) => !open)}><Settings2 aria-hidden="true" /></button>
              <button className="hana-player__icon-button" type="button" aria-expanded={playlistOpen} aria-label={playlistOpen ? "Ocultar lista de episódios" : "Mostrar lista de episódios"} title={playlistOpen ? "Ocultar lista de episódios" : "Mostrar lista de episódios"} onClick={() => setPlaylistOpen((open) => !open)}><ListVideo aria-hidden="true" /></button>
              <span className="hana-player__toolbar-spacer" />
              <button className="hana-player__icon-button" type="button" onClick={() => void toggleFullscreen()} aria-label="Alternar tela cheia" title="Alternar tela cheia"><Maximize aria-hidden="true" /></button>
            </nav>
            </div>}
            {settingsOpen && <section className="hana-player__settings" aria-label="Configurações de reprodução" aria-live="polite">
              <div className="hana-player__settings-heading"><h2>Configurações</h2><button className="hana-player__icon-button" type="button" onClick={() => setSettingsOpen(false)} aria-label="Fechar configurações"><span aria-hidden="true">×</span></button></div>
              <label>Velocidade<select value={state.playbackRate} disabled={state.locked} onChange={(event) => dispatch({ type: "set-rate", rate: Number(event.currentTarget.value) })}>{[0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
              <p><Check aria-hidden="true" /> Legendas em português {captionsEnabled ? "ativadas" : "disponíveis"}</p>
              <p className="hana-player__unsupported">Qualidade e áudio alternativo indisponíveis nesta amostra.</p>
            </section>}
            {state.error && <div className="hana-player__error" role="alert"><p>{errorCopy[state.error]}</p><button type="button" onClick={retry}>Tentar novamente</button></div>}
            {state.buffering && !state.error && <p className="hana-player__buffering" role="status">Carregando mídia…</p>}
          </div>}
          {state.mode === "pure" && <button className="hana-player__pure-toggle" type="button" onClick={() => dispatch({ type: "set-mode", mode: "controls" })}>Mostrar controles</button>}
          {state.mode === "pure" && state.error && <div className="hana-player__error" role="alert"><p>{errorCopy[state.error]}</p><button type="button" onClick={retry}>Tentar novamente</button></div>}
          {state.mode === "pure" && state.buffering && !state.error && <p className="hana-player__pure-status" role="status">Carregando mídia…</p>}
        </div>
        <p className="hana-player__caption">Mídia local sintética · sem acesso a serviços externos</p>
      </section>
      {state.mode === "contextual" && playlistOpen && <aside className="hana-player__panel" aria-label="Lista de episódios"><h2>Próximos episódios</h2><ol className="hana-player__playlist"><li aria-current="true"><span>01</span><span>Amostra sintética de teste</span><span>00:05</span></li></ol><p>Indisponível: esta prévia tem apenas um episódio sintético.</p><label className="hana-player__check"><input aria-label="Próximo episódio" type="checkbox" checked={state.autoNext} disabled onChange={(event) => dispatch({ type: "set-auto-next", enabled: event.currentTarget.checked, hasNext: false })} /> Reprodução automática indisponível</label></aside>}
    </div>
    <div className="hana-player__footer">
      <button type="button" aria-pressed={state.mode === "pure"} onClick={() => dispatch({ type: "set-mode", mode: state.mode === "pure" ? "controls" : "pure" })}>Modo puro</button>
      <button type="button" aria-pressed={state.mode === "controls"} onClick={() => dispatch({ type: "set-mode", mode: "controls" })}>Controles</button>
      <button type="button" aria-pressed={state.mode === "contextual"} onClick={() => dispatch({ type: "set-mode", mode: state.mode === "contextual" ? "controls" : "contextual" })}>Modo contextual</button>
    </div>
    <p className="hana-sr-only" aria-live="polite">{announcement}</p>
  </main>;
}
