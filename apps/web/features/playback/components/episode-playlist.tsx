import type { PlaybackState } from "@hana/ui/playback";

type EpisodePlaylistProps = {
  autoNext: PlaybackState["autoNext"];
  onAutoNextChange: (enabled: boolean) => void;
};

export function EpisodePlaylist({ autoNext, onAutoNextChange }: EpisodePlaylistProps) {
  return <aside className="hana-player__panel" aria-label="Lista de episódios">
    <h2>Próximos episódios</h2>
    <ol className="hana-player__playlist">
      <li aria-current="true"><span>01</span><span>Amostra sintética de teste</span><span>00:05</span></li>
    </ol>
    <p>Indisponível: esta prévia tem apenas um episódio sintético.</p>
    <label className="hana-player__check">
      <input aria-label="Próximo episódio" type="checkbox" checked={autoNext} disabled onChange={(event) => onAutoNextChange(event.currentTarget.checked)} />
      Reprodução automática indisponível
    </label>
  </aside>;
}
