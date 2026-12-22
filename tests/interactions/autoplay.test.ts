/**
 * The autoplay controller, framework-free: a fake scheduler and a fake reduced-motion port drive it, so no timer,
 * DOM or framework is involved.
 */
import { describe, expect, it, vi } from "vitest";
import {
  createAutoplayController,
  type AutoplayScheduler,
  type ReducedMotionPort,
} from "../../src/interactions/index.js";

function fakeScheduler() {
  let next = 1;
  const timers = new Map<number, { callback: () => void; ms: number }>();
  const scheduler: AutoplayScheduler = {
    setInterval(callback, ms) {
      const handle = next++;
      timers.set(handle, { callback, ms });
      return handle;
    },
    clearInterval(handle) {
      timers.delete(handle as number);
    },
  };
  return {
    scheduler,
    timers,
    tick: () => [...timers.values()].forEach((timer) => timer.callback()),
  };
}

function fakePreference(initial = false) {
  let reduced = initial;
  const listeners = new Set<(value: boolean) => void>();
  const port: ReducedMotionPort = {
    matches: () => reduced,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    port,
    listeners,
    set(value: boolean) {
      reduced = value;
      listeners.forEach((listener) => listener(value));
    },
  };
}

function setup(options: { reduced?: boolean; enabled?: boolean } = {}) {
  const time = fakeScheduler();
  const preference = fakePreference(options.reduced);
  const onAdvance = vi.fn();
  const controller = createAutoplayController({
    interval: 5000,
    onAdvance,
    enabled: options.enabled,
    scheduler: time.scheduler,
    reducedMotion: preference.port,
  });
  return { controller, time, preference, onAdvance };
}

describe("createAutoplayController", () => {
  it("creating and not starting touches no timer and no preference", () => {
    const { time, preference } = setup();
    expect(time.timers.size).toBe(0);
    expect(preference.listeners.size).toBe(0);
  });

  it("ticks on the interval after start and stops after stop", () => {
    const { controller, time, onAdvance } = setup();
    controller.start();
    expect([...time.timers.values()].map((timer) => timer.ms)).toEqual([5000]);
    time.tick();
    time.tick();
    expect(onAdvance).toHaveBeenCalledTimes(2);
    controller.stop();
    expect(time.timers.size).toBe(0);
  });

  it("start is idempotent and restartable", () => {
    const { controller, time, preference } = setup();
    controller.start();
    controller.start();
    expect(time.timers.size).toBe(1);
    expect(preference.listeners.size).toBe(1);
    controller.stop();
    expect(preference.listeners.size).toBe(0);
    controller.start();
    expect(time.timers.size).toBe(1);
  });

  it("never ticks under reduced motion, and follows a change of the preference", () => {
    const { controller, time, preference, onAdvance } = setup({ reduced: true });
    controller.start();
    expect(time.timers.size).toBe(0);
    expect(controller.state()).toEqual({ running: false, userPaused: false, reducedMotion: true });
    preference.set(false);
    expect(controller.state().running).toBe(true);
    time.tick();
    expect(onAdvance).toHaveBeenCalledTimes(1);
    preference.set(true);
    expect(time.timers.size).toBe(0);
  });

  it("the visitor's pause stays until play, and play clears the holds", () => {
    const { controller, time } = setup();
    controller.start();
    controller.pause();
    expect(controller.state()).toEqual({ running: false, userPaused: true, reducedMotion: false });
    controller.hold("hover", true);
    controller.hold("hover", false);
    expect(time.timers.size).toBe(0);
    controller.hold("focus", true);
    controller.play();
    // Focus is still inside, but the visitor asked for play: the hold is cleared.
    expect(controller.state().running).toBe(true);
  });

  it("hover and focus holds wait and resume by themselves", () => {
    const { controller, time } = setup();
    controller.start();
    controller.hold("hover", true);
    expect(time.timers.size).toBe(0);
    controller.hold("focus", true);
    controller.hold("hover", false);
    expect(time.timers.size).toBe(0);
    controller.hold("focus", false);
    expect(time.timers.size).toBe(1);
    expect(controller.state().userPaused).toBe(false);
  });

  it("a hold does not resume a visitor's pause", () => {
    const { controller, time } = setup();
    controller.start();
    controller.pause();
    controller.hold("hover", true);
    controller.hold("hover", false);
    expect(time.timers.size).toBe(0);
  });

  it("restart replaces the timer; configure changes the interval and the enabled flag", () => {
    const { controller, time } = setup();
    controller.start();
    const [first] = [...time.timers.keys()];
    controller.restart();
    expect([...time.timers.keys()]).not.toContain(first);
    expect(time.timers.size).toBe(1);
    controller.configure({ interval: 1000 });
    expect([...time.timers.values()].map((timer) => timer.ms)).toEqual([1000]);
    controller.configure({ enabled: false });
    expect(time.timers.size).toBe(0);
    controller.configure({ enabled: true });
    expect(time.timers.size).toBe(1);
  });

  it("a disabled controller stays idle, and an interval of zero or less never ticks", () => {
    const idle = setup({ enabled: false });
    idle.controller.start();
    expect(idle.time.timers.size).toBe(0);
    const zero = setup();
    zero.controller.configure({ interval: 0 });
    zero.controller.start();
    expect(zero.time.timers.size).toBe(0);
  });

  it("subscribers hear every change of the state once, and can unsubscribe", () => {
    const { controller } = setup();
    const heard: boolean[] = [];
    const off = controller.subscribe((state) => heard.push(state.running));
    controller.start();
    controller.pause();
    controller.pause();
    controller.play();
    expect(heard).toEqual([true, false, true]);
    off();
    controller.pause();
    expect(heard).toHaveLength(3);
  });
});
