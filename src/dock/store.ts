export const DOCK_MIN_HEIGHT = 50;
export const DOCK_MAX_HEIGHT = 100;
export const DOCK_DEFAULT_HEIGHT = 62;

export interface DockState {
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  heightPct: number;
  restorePct: number;
  title: string;
}

export type DockInitial = Partial<DockState>;
export type DockListener = (state: Readonly<DockState>) => void;

export interface DockStore {
  get(): Readonly<DockState>;
  open(): void;
  minimize(): void;
  restore(): void;
  maximize(): void;
  setHeight(pct: number): void;
  preset(pct: number): void;
  subscribe(listener: DockListener): () => void;
  unsubscribe(listener: DockListener): void;
}

export function clampHeight(value: number): number {
  if (!Number.isFinite(value)) return DOCK_DEFAULT_HEIGHT;
  return Math.min(DOCK_MAX_HEIGHT, Math.max(DOCK_MIN_HEIGHT, value));
}

function normalizeInitial(initial: DockInitial): DockState {
  let heightPct = clampHeight(initial.heightPct ?? DOCK_DEFAULT_HEIGHT);
  let restorePct = clampHeight(initial.restorePct ?? (heightPct < DOCK_MAX_HEIGHT ? heightPct : DOCK_DEFAULT_HEIGHT));
  let maximized = initial.maximized ?? heightPct === DOCK_MAX_HEIGHT;

  if (maximized) {
    if (heightPct < DOCK_MAX_HEIGHT) {
      restorePct = heightPct;
      heightPct = DOCK_MAX_HEIGHT;
    }
  } else if (heightPct === DOCK_MAX_HEIGHT) {
    maximized = true;
  }

  const open = initial.open ?? true;
  const minimized = initial.minimized ?? false;
  const isMinimized = minimized || !open;

  return {
    open: !isMinimized,
    minimized: isMinimized,
    maximized,
    heightPct,
    restorePct,
    title: typeof initial.title === "string" ? initial.title : "Dock",
  };
}

function sameState(left: Readonly<DockState>, right: Readonly<DockState>): boolean {
  return (
    left.open === right.open &&
    left.minimized === right.minimized &&
    left.maximized === right.maximized &&
    left.heightPct === right.heightPct &&
    left.restorePct === right.restorePct &&
    left.title === right.title
  );
}

export function createDockStore(initial: DockInitial = {}): DockStore {
  let state = normalizeInitial(initial);
  const listeners = new Set<DockListener>();

  function emit(next: DockState): void {
    if (sameState(state, next)) return;
    state = next;
    for (const listener of [...listeners]) listener(state);
  }

  function setHeight(pct: number): void {
    const heightPct = clampHeight(pct);
    let restorePct = state.restorePct;
    if (heightPct === DOCK_MAX_HEIGHT && state.heightPct < DOCK_MAX_HEIGHT) {
      restorePct = state.heightPct;
    } else if (heightPct < DOCK_MAX_HEIGHT) {
      restorePct = heightPct;
    }
    emit({
      ...state,
      open: true,
      minimized: false,
      maximized: heightPct === DOCK_MAX_HEIGHT,
      heightPct,
      restorePct,
    });
  }

  function open(): void {
    emit({ ...state, open: true, minimized: false });
  }

  function minimize(): void {
    emit({ ...state, open: false, minimized: true });
  }

  function restore(): void {
    if (state.minimized) {
      emit({ ...state, open: true, minimized: false });
      return;
    }

    if (state.maximized || state.heightPct === DOCK_MAX_HEIGHT) {
      const target =
        state.restorePct >= DOCK_MIN_HEIGHT && state.restorePct < DOCK_MAX_HEIGHT
          ? state.restorePct
          : DOCK_DEFAULT_HEIGHT;
      emit({
        ...state,
        open: true,
        minimized: false,
        maximized: false,
        heightPct: target,
        restorePct: target,
      });
      return;
    }

    emit({ ...state, open: true, minimized: false });
  }

  function maximize(): void {
    if (state.heightPct >= DOCK_MAX_HEIGHT) {
      emit({ ...state, open: true, minimized: false, maximized: true });
      return;
    }
    emit({
      ...state,
      open: true,
      minimized: false,
      maximized: true,
      restorePct: state.heightPct,
      heightPct: DOCK_MAX_HEIGHT,
    });
  }

  function subscribe(listener: DockListener): () => void {
    listeners.add(listener);
    return () => unsubscribe(listener);
  }

  function unsubscribe(listener: DockListener): void {
    listeners.delete(listener);
  }

  return {
    get: () => state,
    open,
    minimize,
    restore,
    maximize,
    setHeight,
    preset: setHeight,
    subscribe,
    unsubscribe,
  };
}
