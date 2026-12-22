/**
 * Autoplay controller — framework-free core.
 *
 * Decides when an auto-advancing widget (a carousel) should tick. It owns the timer, the visitor's pause choice, the
 * temporary holds for pointer hover and keyboard focus, and the reduced-motion preference. Time and the preference
 * come in through two ports, so a test (or a host that is not a browser) supplies its own. No framework, no `node:`.
 *
 * Rules: while the preference is "reduce" the controller never ticks. A hold (hover, focus) waits and lets go on its
 * own; a visitor's pause stays until `play()`. Pressing play clears the holds, so the visitor's choice wins.
 */

/** The timers the controller needs. The default adapter wraps `setInterval`. */
export interface AutoplayScheduler {
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

/** The reduced-motion query. The default adapter wraps `matchMedia`. */
export interface ReducedMotionPort {
  matches(): boolean;
  /** Calls `listener` when the preference changes; returns the unsubscribe function. */
  subscribe(listener: (reduced: boolean) => void): () => void;
}

export type AutoplayHold = "hover" | "focus";

export interface AutoplayState {
  /** The timer is ticking right now. */
  readonly running: boolean;
  /** The visitor pressed pause. */
  readonly userPaused: boolean;
  /** The visitor prefers reduced motion; the controller does not tick. */
  readonly reducedMotion: boolean;
}

export interface AutoplayOptions {
  /** Milliseconds between ticks. */
  readonly interval: number;
  /** Called on every tick. */
  readonly onAdvance: () => void;
  /** `false` keeps the controller idle (a single slide, or autoplay switched off). Defaults to `true`. */
  readonly enabled?: boolean;
  readonly scheduler?: AutoplayScheduler;
  readonly reducedMotion?: ReducedMotionPort;
}

export interface AutoplayController {
  /** Reads the preference, subscribes to it and starts ticking when allowed. Safe to call twice. */
  start(): void;
  /** Stops the timer and the subscription. `start()` may be called again. */
  stop(): void;
  /** Changes the interval or the enabled flag; the countdown restarts. */
  configure(options: { readonly interval?: number; readonly enabled?: boolean }): void;
  /** The visitor's pause. */
  pause(): void;
  /** The visitor's play: clears the pause and the holds. */
  play(): void;
  /** Starts or ends a hold (pointer over the widget, focus inside it). */
  hold(kind: AutoplayHold, active: boolean): void;
  /** Restarts the countdown; call after a manual slide change. */
  restart(): void;
  state(): AutoplayState;
  /** Calls `listener` when the state changes; returns the unsubscribe function. */
  subscribe(listener: (state: AutoplayState) => void): () => void;
}

/** Default scheduler: the platform timers. */
export const intervalScheduler: AutoplayScheduler = {
  setInterval: (callback, ms) => globalThis.setInterval(callback, ms),
  clearInterval: (handle) => globalThis.clearInterval(handle as ReturnType<typeof globalThis.setInterval>),
};

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Default reduced-motion port: `window.matchMedia`. The query runs when the port is used (never at creation), so a
 * controller can be created on the server. It needs a window with `matchMedia`; a missing one throws, as a missing
 * platform feature should.
 */
export function matchMediaReducedMotion(): ReducedMotionPort {
  let list: MediaQueryList | undefined;
  const query = (): MediaQueryList => (list ??= (globalThis as { window: Window }).window.matchMedia(REDUCE_QUERY));
  return {
    matches: () => query().matches,
    subscribe(listener) {
      const handler = (event: MediaQueryListEvent): void => listener(event.matches);
      const media = query();
      media.addEventListener("change", handler);
      return () => media.removeEventListener("change", handler);
    },
  };
}

export function createAutoplayController(options: AutoplayOptions): AutoplayController {
  const scheduler = options.scheduler ?? intervalScheduler;
  const preference = options.reducedMotion ?? matchMediaReducedMotion();
  let interval = options.interval;
  let enabled = options.enabled ?? true;
  let started = false;
  let userPaused = false;
  let reduced = false;
  const holds: Record<AutoplayHold, boolean> = { hover: false, focus: false };
  let handle: unknown = null;
  let unsubscribe: (() => void) | null = null;
  let last: AutoplayState = { running: false, userPaused: false, reducedMotion: false };
  const listeners = new Set<(state: AutoplayState) => void>();

  const clear = (): void => {
    if (handle !== null) scheduler.clearInterval(handle);
    handle = null;
  };

  const canRun = (): boolean =>
    started && enabled && !userPaused && !reduced && !holds.hover && !holds.focus && interval > 0;

  /** Re-evaluates the conditions: the timer follows them, and listeners hear about a changed state. */
  const sync = (restart: boolean): void => {
    if (restart || !canRun()) clear();
    if (canRun() && handle === null) handle = scheduler.setInterval(() => options.onAdvance(), interval);
    const next: AutoplayState = { running: handle !== null, userPaused, reducedMotion: reduced };
    if (
      next.running === last.running &&
      next.userPaused === last.userPaused &&
      next.reducedMotion === last.reducedMotion
    )
      return;
    last = next;
    for (const listener of [...listeners]) listener(next);
  };

  return {
    start() {
      if (started) return;
      started = true;
      reduced = preference.matches();
      unsubscribe = preference.subscribe((value) => {
        reduced = value;
        sync(true);
      });
      sync(true);
    },
    stop() {
      started = false;
      clear();
      unsubscribe?.();
      unsubscribe = null;
      sync(false);
    },
    configure(next) {
      if (next.interval !== undefined) interval = next.interval;
      if (next.enabled !== undefined) enabled = next.enabled;
      sync(true);
    },
    pause() {
      userPaused = true;
      sync(true);
    },
    play() {
      userPaused = false;
      holds.hover = false;
      holds.focus = false;
      sync(true);
    },
    hold(kind, active) {
      if (holds[kind] === active) return;
      holds[kind] = active;
      // Letting go restarts the countdown, so a slide never changes the instant the pointer leaves.
      sync(true);
    },
    restart() {
      sync(true);
    },
    state: () => last,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
