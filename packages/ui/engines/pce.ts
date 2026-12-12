export type PceSelection = {
  workId: string;
  shelfId: string;
  anchorId: string;
  index: number;
  scrollX: number;
  scrollY: number;
  focusId?: string;
};

export type PceState = {
  selection: PceSelection | null;
  preview: "idle" | "loading" | "ready" | "failed";
  destination: "home" | "hub";
};

export type PceAction =
  | { type: "select"; context: PceSelection }
  | { type: "collapse" }
  | { type: "preview-start" }
  | { type: "preview-ready" }
  | { type: "preview-failed" }
  | { type: "preview-cancel" }
  | { type: "open-hub" }
  | { type: "return-home" }
  | { type: "reconcile-catalog"; availableAnchorIds: readonly string[] };

export const initialPceState: PceState = { selection: null, preview: "idle", destination: "home" };

/** ENG-001 state machine. It keeps one reversible selection and never starts media itself. */
export function reducePceState(state: PceState, action: PceAction): PceState {
  switch (action.type) {
    case "select":
      return { selection: action.context, preview: "idle", destination: "home" };
    case "collapse":
      return { ...state, selection: null, preview: "idle" };
    case "preview-start":
      return state.selection ? { ...state, preview: "loading" } : state;
    case "preview-ready":
      return state.selection && state.preview === "loading" ? { ...state, preview: "ready" } : state;
    case "preview-failed":
      return state.selection ? { ...state, preview: "failed" } : state;
    case "preview-cancel":
      return { ...state, preview: "idle" };
    case "open-hub":
      return state.selection ? { ...state, destination: "hub", preview: "idle" } : state;
    case "return-home":
      return { ...state, destination: "home" };
    case "reconcile-catalog":
      return state.selection && !action.availableAnchorIds.includes(state.selection.anchorId)
        ? { ...state, selection: null, preview: "idle" }
        : state;
  }
}

/** Outside actions collapse the contextual state and return exactly one action for the caller to dispatch. */
export function resolvePceOutsideAction<T>(state: PceState, originalAction: T) {
  return {
    nextState: { ...state, selection: null, preview: "idle" as const },
    actionToDispatch: originalAction,
  };
}
