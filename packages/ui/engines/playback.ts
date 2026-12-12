export type PlaybackMode = "pure" | "controls" | "contextual";
export type PlaybackError = "access" | "network" | "format" | "unknown";

export type PlaybackState = {
  mode: PlaybackMode;
  locked: boolean;
  autoNext: boolean;
  playbackRate: number;
  currentTime: number;
  duration: number;
  paused: boolean;
  buffering: boolean;
  error: PlaybackError | null;
};

export type PlaybackAction =
  | { type: "set-mode"; mode: PlaybackMode }
  | { type: "toggle-lock" }
  | { type: "set-auto-next"; enabled: boolean; hasNext: boolean }
  | { type: "set-rate"; rate: number }
  | { type: "seek"; time: number }
  | { type: "time"; currentTime: number; duration: number }
  | { type: "playing"; paused: boolean }
  | { type: "buffering"; buffering: boolean }
  | { type: "error"; error: PlaybackError }
  | { type: "retry" };

export const initialPlaybackState: PlaybackState = {
  mode: "controls",
  locked: false,
  autoNext: false,
  playbackRate: 1,
  currentTime: 0,
  duration: 0,
  paused: true,
  buffering: false,
  error: null,
};

const supportedRates = new Set([0.75, 1, 1.25, 1.5, 2]);

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  switch (action.type) {
    case "set-mode": return { ...state, mode: action.mode };
    case "toggle-lock": return { ...state, locked: !state.locked };
    case "set-auto-next": return { ...state, autoNext: action.hasNext && action.enabled };
    case "set-rate": return supportedRates.has(action.rate) ? { ...state, playbackRate: action.rate } : state;
    case "seek": return state.locked || !Number.isFinite(action.time) || state.duration <= 0
      ? state : { ...state, currentTime: Math.min(state.duration, Math.max(0, action.time)) };
    case "time": return {
      ...state,
      currentTime: Number.isFinite(action.currentTime) ? Math.max(0, action.currentTime) : state.currentTime,
      duration: Number.isFinite(action.duration) ? Math.max(0, action.duration) : state.duration,
    };
    case "playing": return { ...state, paused: action.paused, buffering: false, error: null };
    case "buffering": return { ...state, buffering: action.buffering };
    case "error": return { ...state, paused: true, buffering: false, error: action.error };
    case "retry": return { ...state, error: null, buffering: true };
  }
}

export function classifyMediaError(code: number): PlaybackError {
  if (code === 2) return "network";
  if (code === 3 || code === 4) return "format";
  return "unknown";
}

export function formatPlaybackTime(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}
