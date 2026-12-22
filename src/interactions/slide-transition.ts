/**
 * Slide transition port — framework-free core.
 *
 * A widget that changes slides hands the state update to a `SlideTransitionPort`. Two adapters ship: the view
 * transition adapter, used where `document.startViewTransition` exists, and the CSS adapter, which only runs the
 * update and lets the widget's own CSS transition move the slides. No framework, no `node:`.
 */

export type SlideTransitionKind = "fade" | "slide";

export interface SlideTransitionRequest {
  readonly kind: SlideTransitionKind;
  /** The element that holds the slides (it clips them); the view transition captures this element. */
  readonly target: HTMLElement;
  /** `1` when the new slide comes from the end side, `-1` from the start side. Used by `slide`. */
  readonly direction: 1 | -1;
}

export interface SlideTransitionPort {
  /**
   * `view-transition`: the port animates the change itself, so the widget turns its CSS transitions off.
   * `css`: the widget's own CSS transition animates the change.
   */
  readonly drives: "view-transition" | "css";
  /**
   * Runs `update`, which changes the visible slide. It may return a promise that settles once the new slide is in
   * the DOM; the view transition adapter waits for it before it captures the new state.
   */
  run(update: () => void | Promise<void>, request: SlideTransitionRequest): void;
}

/** The fallback adapter: a plain update. The widget's CSS transition does the animation. */
export const cssTransitionAdapter: SlideTransitionPort = {
  drives: "css",
  run(update) {
    void update();
  },
};

interface ViewTransitionLike {
  readonly ready: Promise<unknown>;
  readonly finished: Promise<unknown>;
}

interface ViewTransitionHost {
  startViewTransition?: (update: () => void | Promise<void>) => ViewTransitionLike;
}

export const SLIDE_VIEW_TRANSITION_NAME = "cms-slides";

const FALLBACK_DURATION_MS = 500;
const FALLBACK_EASING = "ease-in-out";

/** `"320ms"` or `"0.3s"` to milliseconds; `null` for anything else. */
function toMilliseconds(value: string): number | null {
  const match = /^\s*(\d*\.?\d+)(ms|s)\s*$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * (match[2] === "s" ? 1000 : 1);
}

/** The motion tokens when the page defines them, else the duration and easing the carousel always had. */
function timing(target: HTMLElement): { duration: number; easing: string } {
  const style = getComputedStyle(target);
  const duration = toMilliseconds(style.getPropertyValue("--cms-motion-duration-slow")) ?? FALLBACK_DURATION_MS;
  const easing = style.getPropertyValue("--cms-motion-ease-standard").trim() || FALLBACK_EASING;
  return { duration, easing };
}

/**
 * The view transition adapter. The slide area is the named element; its old and new states cross-fade (`fade`) or
 * move past each other and are clipped to the area (`slide`), over the slow duration and the standard easing.
 * Where `startViewTransition` is missing at run time, it falls back to a plain update.
 */
export function createViewTransitionAdapter(host: ViewTransitionHost = document): SlideTransitionPort {
  return {
    drives: "view-transition",
    run(update, { kind, target, direction }) {
      if (typeof host.startViewTransition !== "function") {
        void update();
        return;
      }
      const root = target.ownerDocument.documentElement;
      // Only the slide area is captured. The page root is left out, and the area's siblings (overlay, arrows, dots,
      // buttons) are captured as layers of their own, so they stay above the slides and keep their place.
      const siblings = [...(target.parentElement?.children ?? [])].filter(
        (element): element is HTMLElement => element !== target && element instanceof HTMLElement,
      );
      const named: [HTMLElement, string][] = [
        [root, "none"],
        [target, SLIDE_VIEW_TRANSITION_NAME],
        ...siblings.map((element, index): [HTMLElement, string] => [
          element,
          `${SLIDE_VIEW_TRANSITION_NAME}-layer-${index}`,
        ]),
      ];
      const { duration, easing } = timing(target);
      for (const [element, name] of named) element.style.setProperty("view-transition-name", name);
      const transition = host.startViewTransition(() => update());
      const release = (): void => {
        for (const [element] of named) element.style.removeProperty("view-transition-name");
      };
      transition.ready.then(() => {
        // The snapshot layer must not swallow clicks while the change runs.
        root.animate([{ pointerEvents: "none" }, { pointerEvents: "none" }], {
          duration,
          pseudoElement: "::view-transition",
        });
        const options = (part: "group" | "old" | "new"): KeyframeAnimationOptions => ({
          duration,
          easing,
          fill: "both",
          pseudoElement: `::view-transition-${part}(${SLIDE_VIEW_TRANSITION_NAME})`,
        });
        if (kind === "fade") {
          root.animate([{ opacity: 1 }, { opacity: 0 }], options("old"));
          root.animate([{ opacity: 0 }, { opacity: 1 }], options("new"));
          return;
        }
        const edge = `${100 * direction}%`;
        const away = `${-100 * direction}%`;
        // Clip the moving images to the slide area; keep both fully opaque so they do not cross-fade as well.
        root.animate([{ clipPath: "inset(0)" }, { clipPath: "inset(0)" }], options("group"));
        root.animate(
          [
            { transform: "translateX(0)", opacity: 1 },
            { transform: `translateX(${away})`, opacity: 1 },
          ],
          options("old"),
        );
        root.animate(
          [
            { transform: `translateX(${edge})`, opacity: 1 },
            { transform: "translateX(0)", opacity: 1 },
          ],
          options("new"),
        );
      }, release);
      transition.finished.then(release, release);
    },
  };
}

/** The default view transition adapter, bound to the page's `document` when it runs. */
export const viewTransitionAdapter: SlideTransitionPort = {
  drives: "view-transition",
  run(update, request) {
    createViewTransitionAdapter(request.target.ownerDocument as unknown as ViewTransitionHost).run(update, request);
  },
};

/** The adapter for a document: the view transition adapter where the API exists, else the CSS adapter. */
export function selectSlideTransition(host: ViewTransitionHost = document): SlideTransitionPort {
  return typeof host.startViewTransition === "function" ? viewTransitionAdapter : cssTransitionAdapter;
}
