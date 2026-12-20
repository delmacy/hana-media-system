import { ArrowLeft, Captions, ListVideo, LockKeyhole, LockKeyholeOpen, Maximize, Pause, Play, Settings2, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";
import type { PlaybackState } from "@hana/ui/playback";
import { formatPlaybackTime } from "@hana/ui/playback";
import { PlayerIconButton } from "./player-icon-button";
import { PlayerSettingsOverlay } from "./player-settings-overlay";

type PlayerControlsOverlayProps = {
  state: PlaybackState;
  settingsOpen: boolean;
  playlistOpen: boolean;
  captionsAvailable: boolean;
  captionsEnabled: boolean;
  volume: number;
  errorMessage: string | null;
  buffering: boolean;
  onPlaybackToggle: () => void;
  onSeekBy: (offset: number) => void;
  onSeekTo: (time: number) => void;
  onLockToggle: () => void;
  onFullscreenToggle: () => void;
  onSettingsToggle: () => void;
  onSettingsClose: () => void;
  onPlaylistToggle: () => void;
  onCaptionsToggle: () => void;
  onVolumeChange: (volume: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onRetry: () => void;
};

export function PlayerControlsOverlay({
  state, settingsOpen, playlistOpen, captionsAvailable, captionsEnabled, volume, errorMessage, buffering,
  onPlaybackToggle, onSeekBy, onSeekTo, onLockToggle, onFullscreenToggle, onSettingsToggle,
  onSettingsClose, onPlaylistToggle, onCaptionsToggle, onVolumeChange, onPlaybackRateChange, onRetry,
}: PlayerControlsOverlayProps) {
  return <div className="hana-player__controls" aria-label="Controles de reprodução">
    <header className="hana-player__topbar pg4:flex pg4:items-center pg4:gap-2">
      <a className="hana-player__icon-button" href="/dev/home" aria-label="Voltar ao Hub"><ArrowLeft aria-hidden="true" /><span className="hana-sr-only">Voltar ao Hub</span></a>
      <div className="hana-player__media-title"><strong>Estação ao Luar</strong><span>Episódio 01 · amostra sintética</span></div>
      <PlayerIconButton onClick={onLockToggle} aria-pressed={state.locked} label={state.locked ? "Desbloquear controles" : "Bloquear controles"}>
        {state.locked ? <LockKeyhole aria-hidden="true" /> : <LockKeyholeOpen aria-hidden="true" />}
      </PlayerIconButton>
    </header>

    {!state.locked && <div className="hana-player__center-controls" aria-label="Controles principais">
      <PlayerIconButton className="hana-player__skip" onClick={() => onSeekBy(-10)} disabled={state.duration <= 0} label="Voltar 10 segundos"><SkipBack aria-hidden="true" /><span>10</span></PlayerIconButton>
      <PlayerIconButton className="hana-player__play" onClick={onPlaybackToggle} disabled={Boolean(state.error)} label={state.paused ? "Reproduzir" : "Pausar"}>
        {state.paused ? <Play aria-hidden="true" fill="currentColor" /> : <Pause aria-hidden="true" fill="currentColor" />}
      </PlayerIconButton>
      <PlayerIconButton className="hana-player__skip" onClick={() => onSeekBy(10)} disabled={state.duration <= 0} label="Avançar 10 segundos"><SkipForward aria-hidden="true" /><span>10</span></PlayerIconButton>
    </div>}

    {!state.locked && <div className="hana-player__bottom-controls">
      <div className="hana-player__seek-row">
        <span aria-label="Tempo atual e duração">{formatPlaybackTime(state.currentTime)} / {formatPlaybackTime(state.duration)}</span>
        <input aria-label="Posição da reprodução" type="range" min="0" max={Math.max(0, state.duration)} step="0.1" value={Math.min(state.currentTime, state.duration || 0)} disabled={state.duration <= 0} onChange={(event) => onSeekTo(Number(event.currentTarget.value))} />
      </div>
      <nav className="hana-player__toolbar" aria-label="Mais controles">
        <div className="hana-player__volume">
          <PlayerIconButton label={volume === 0 ? "Ativar volume" : "Silenciar"} onClick={() => onVolumeChange(volume === 0 ? 1 : 0)}>{volume === 0 ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}</PlayerIconButton>
          <input aria-label="Volume" type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => onVolumeChange(Number(event.currentTarget.value))} />
        </div>
        <PlayerIconButton disabled={!captionsAvailable} label={captionsEnabled ? "Desativar legendas" : "Ativar legendas"} aria-pressed={captionsEnabled} onClick={onCaptionsToggle}><Captions aria-hidden="true" /></PlayerIconButton>
        <PlayerIconButton label="Configurações de reprodução" aria-expanded={settingsOpen} onClick={onSettingsToggle}><Settings2 aria-hidden="true" /></PlayerIconButton>
        <PlayerIconButton label={playlistOpen ? "Ocultar lista de episódios" : "Mostrar lista de episódios"} aria-expanded={playlistOpen} onClick={onPlaylistToggle}><ListVideo aria-hidden="true" /></PlayerIconButton>
        <span className="hana-player__toolbar-spacer" />
        <PlayerIconButton label="Alternar tela cheia" onClick={onFullscreenToggle}><Maximize aria-hidden="true" /></PlayerIconButton>
      </nav>
    </div>}

    {settingsOpen && <PlayerSettingsOverlay captionsAvailable={captionsAvailable} playbackRate={state.playbackRate} locked={state.locked} captionsEnabled={captionsEnabled} onRateChange={onPlaybackRateChange} onClose={onSettingsClose} />}
    {errorMessage && <div className="hana-player__error" role="alert"><p>{errorMessage}</p><button type="button" onClick={onRetry}>Tentar novamente</button></div>}
    {buffering && !errorMessage && <p className="hana-player__buffering" role="status">Carregando mídia…</p>}
  </div>;
}
