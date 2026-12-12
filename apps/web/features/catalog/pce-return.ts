import type { PceState, PceSelection } from "@hana/ui/pce";

function isSelection(value: unknown): value is PceSelection {
  if (!value || typeof value !== "object") return false;
  const selection = value as Partial<PceSelection>;
  return typeof selection.workId === "string"
    && typeof selection.shelfId === "string"
    && typeof selection.anchorId === "string"
    && typeof selection.focusId === "string"
    && Number.isInteger(selection.index) && Number(selection.index) >= 0
    && Number.isFinite(selection.scrollX) && Number(selection.scrollX) >= 0
    && Number.isFinite(selection.scrollY) && Number(selection.scrollY) >= 0;
}

/** Parse only the non-sensitive, same-tab PCE context needed to return from a Work Hub. */
export function parsePceReturnState(serialized: string | null): PceState | null {
  if (!serialized) return null;
  try {
    const state = JSON.parse(serialized) as Partial<PceState>;
    if (state.destination !== "hub" || !isSelection(state.selection)) return null;
    return { selection: state.selection, preview: "idle", destination: "hub" };
  } catch {
    return null;
  }
}
