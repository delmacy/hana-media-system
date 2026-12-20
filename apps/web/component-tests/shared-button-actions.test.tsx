import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, IconButton } from "@hana/ui/primitives";
import { ContentShelf, EpisodeCard, ResumeCard, WorkCard } from "@hana/ui/cards";
import { initialPlaybackState } from "@hana/ui/playback";
import { EpisodeProgressExperiment } from "../features/work-hub/components/episode-progress-experiment";
import { PlayerControlsOverlay } from "../features/playback/components/player-controls-overlay";
import { expect, test, vi } from "vitest";

test("BTN buttons deliver one click, preserve their default action type, and block pending clicks", async () => {
  const user = userEvent.setup();
  const onClick = vi.fn();
  render(<Button onClick={onClick}>Salvar</Button>);
  const button = screen.getByRole("button", { name: "Salvar" });

  expect(button).toHaveAttribute("type", "button");
  await user.click(button);
  expect(onClick).toHaveBeenCalledTimes(1);

  const pending = vi.fn();
  render(<Button pending onClick={pending}>Salvando</Button>);
  const pendingButton = screen.getByRole("button", { name: "Salvando" });
  expect(pendingButton).toBeDisabled();
  await user.click(pendingButton);
  expect(pending).not.toHaveBeenCalled();
});

test("BTN IconButton preserves its accessible name and click handler", async () => {
  const user = userEvent.setup();
  const onClick = vi.fn();
  render(<IconButton aria-label="Fechar painel" onClick={onClick}>×</IconButton>);

  await user.click(screen.getByRole("button", { name: "Fechar painel" }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

test("CARD-001 keeps opening and save clicks separate", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  const onSave = vi.fn();
  render(<WorkCard workId="work-1" title="Obra de teste" onSelect={onSelect} onSave={onSave} />);

  await user.click(screen.getByRole("button", { name: "Salvar Obra de teste na biblioteca" }));
  expect(onSave).toHaveBeenCalledWith("work-1", true);
  expect(onSelect).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Abrir obra: Obra de teste" }));
  expect(onSelect).toHaveBeenCalledWith("work-1", "work-card");
  expect(onSave).toHaveBeenCalledTimes(1);
});

test("CARD-002 only emits playback requests for enabled episode buttons", async () => {
  const user = userEvent.setup();
  const onPlay = vi.fn();
  render(<>
    <EpisodeCard episodeId="episode-1" number={1} title="Liberado" status="available" onPlay={onPlay} />
    <EpisodeCard episodeId="episode-2" number={2} title="Bloqueado" status="unavailable" onPlay={onPlay} />
  </>);

  const blocked = screen.getByRole("button", { name: "Episódio 2: indisponível" });
  expect(blocked).toBeDisabled();
  await user.click(blocked);
  expect(onPlay).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Reproduzir episódio 1: Liberado" }));
  expect(onPlay).toHaveBeenCalledExactlyOnceWith("episode-1");
});

test("CARD-003 forwards the requested work, episode and resume position", async () => {
  const user = userEvent.setup();
  const onResume = vi.fn();
  render(<ResumeCard workId="work-3" episodeId="episode-3" title="Retomar" episodeLabel="Episódio 3" positionSeconds={87} durationSeconds={240} onResume={onResume} />);

  await user.click(screen.getByRole("button", { name: "Retomar Retomar, Episódio 3" }));
  expect(onResume).toHaveBeenCalledExactlyOnceWith("work-3", "episode-3", 87);
});

test("BLK-004 requests the next cursor once and disables the action while loading", async () => {
  const user = userEvent.setup();
  const onLoadMore = vi.fn();
  const shelf = (loadingMore = false) => <ContentShelf
    shelfId="load-more-test"
    title="Novidades"
    items={[{ id: "work-1", title: "Obra" }]}
    getKey={(item) => item.id}
    renderItem={(item) => <span>{item.title}</span>}
    nextCursor="cursor-2"
    loadingMore={loadingMore}
    onLoadMore={onLoadMore}
  />;
  const view = render(shelf());

  await user.click(screen.getByRole("button", { name: "Carregar mais" }));
  expect(onLoadMore).toHaveBeenCalledExactlyOnceWith("cursor-2");
  view.rerender(shelf(true));
  const pendingButton = screen.getByRole("button", { name: "Carregar mais" });
  expect(pendingButton).toBeDisabled();
  await user.click(pendingButton);
  expect(onLoadMore).toHaveBeenCalledTimes(1);
});

test("circular episode examples cannot start unavailable playback", async () => {
  const user = userEvent.setup();
  const onPlay = vi.fn();
  render(<EpisodeProgressExperiment
    workTitle="Obra de teste"
    episodes={[{ id: "episode-1", number: 1, title: "Primeiro", durationLabel: "42 min" }]}
    canPlay={false}
    onPlay={onPlay}
  />);
  const episode = screen.getByRole("button", { name: /Episódio 1.*Não iniciado · 0%/ });
  expect(episode).toBeDisabled();
  await user.click(episode);
  expect(onPlay).not.toHaveBeenCalled();
});

test("ENG-004 player control buttons dispatch the matching actions", async () => {
  const user = userEvent.setup();
  const onPlaybackToggle = vi.fn();
  const onSeekBy = vi.fn();
  const onLockToggle = vi.fn();
  const onFullscreenToggle = vi.fn();
  const onSettingsToggle = vi.fn();
  const onPlaylistToggle = vi.fn();
  const onCaptionsToggle = vi.fn();
  const props = {
    state: { ...initialPlaybackState, duration: 90 },
    settingsOpen: false,
    playlistOpen: true,
    captionsAvailable: true, captionsEnabled: false,
    volume: 1,
    errorMessage: null,
    buffering: false,
    onPlaybackToggle,
    onSeekBy,
    onSeekTo: vi.fn(),
    onLockToggle,
    onFullscreenToggle,
    onSettingsToggle,
    onSettingsClose: vi.fn(),
    onPlaylistToggle,
    onCaptionsToggle,
    onVolumeChange: vi.fn(),
    onPlaybackRateChange: vi.fn(),
    onRetry: vi.fn(),
  };
  render(<PlayerControlsOverlay {...props} />);

  await user.click(screen.getByRole("button", { name: "Reproduzir" }));
  await user.click(screen.getByRole("button", { name: "Voltar 10 segundos" }));
  await user.click(screen.getByRole("button", { name: "Avançar 10 segundos" }));
  await user.click(screen.getByRole("button", { name: "Ativar legendas" }));
  await user.click(screen.getByRole("button", { name: "Configurações de reprodução" }));
  await user.click(screen.getByRole("button", { name: "Ocultar lista de episódios" }));
  await user.click(screen.getByRole("button", { name: "Alternar tela cheia" }));
  await user.click(screen.getByRole("button", { name: "Bloquear controles" }));

  expect(onPlaybackToggle).toHaveBeenCalledOnce();
  expect(onSeekBy.mock.calls).toEqual([[-10], [10]]);
  expect(onCaptionsToggle).toHaveBeenCalledOnce();
  expect(onSettingsToggle).toHaveBeenCalledOnce();
  expect(onPlaylistToggle).toHaveBeenCalledOnce();
  expect(onFullscreenToggle).toHaveBeenCalledOnce();
  expect(onLockToggle).toHaveBeenCalledOnce();
});
