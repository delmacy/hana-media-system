import { Check } from "lucide-react";
import type { PlaybackState } from "@hana/ui/playback";
import { PlayerIconButton } from "./player-icon-button";

type PlayerSettingsOverlayProps = {
  playbackRate: PlaybackState["playbackRate"];
  locked: boolean;
  captionsAvailable: boolean;
  captionsEnabled: boolean;
  onRateChange: (rate: number) => void;
  onClose: () => void;
};

export function PlayerSettingsOverlay({ playbackRate, locked, captionsAvailable, captionsEnabled, onRateChange, onClose }: PlayerSettingsOverlayProps) {
  return <section className="hana-player__settings" aria-label="Configurações de reprodução" aria-live="polite">
    <div className="hana-player__settings-heading">
      <h2>Configurações</h2>
      <PlayerIconButton label="Fechar configurações" onClick={onClose}><span aria-hidden="true">×</span></PlayerIconButton>
    </div>
    <label>Velocidade
      <select value={playbackRate} disabled={locked} onChange={(event) => onRateChange(Number(event.currentTarget.value))}>
        {[0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
      </select>
    </label>
    <p><Check aria-hidden="true" /> {captionsAvailable ? `Legendas em português ${captionsEnabled ? "ativadas" : "disponíveis"}` : "Sem legendas para esta amostra"}</p>
    <p className="hana-player__unsupported">Qualidade e áudio alternativo indisponíveis nesta amostra.</p>
  </section>;
}
