import { useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { handleDockKey } from "../../dock/keymap.js";
import { DOCK_MAX_HEIGHT, DOCK_MIN_HEIGHT, type DockState, type DockStore } from "../../dock/store.js";

export function useDockStore(store: DockStore): Readonly<DockState> {
  return useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.get(),
    () => store.get(),
  );
}

export interface DockShellProps {
  store: DockStore;
  children?: ReactNode;
}

export function DockShell({ store, children }: DockShellProps) {
  const state = useDockStore(store);
  const open = state.open && !state.minimized;

  function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
    handleDockKey(store, event);
  }

  function toggleMaximize(): void {
    if (state.maximized) store.restore();
    else store.maximize();
  }

  return (
    <section
      data-dock-part="dock"
      data-open={open}
      data-minimized={state.minimized}
      data-maximized={state.maximized}
      aria-label={state.title}
      onKeyDown={onKeyDown}
    >
      <div data-dock-part="resizer" hidden={!open}>
        <div
          data-dock-part="separator"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize dock"
          aria-valuemin={DOCK_MIN_HEIGHT}
          aria-valuemax={DOCK_MAX_HEIGHT}
          aria-valuenow={state.heightPct}
          tabIndex={open ? 0 : -1}
          onDoubleClick={toggleMaximize}
        />
      </div>
      <div data-dock-part="bar">
        <span data-dock-part="title">{state.title}</span>
        <span data-dock-part="height">{`${state.heightPct}%`}</span>
        <button
          type="button"
          data-dock-part="minimize"
          aria-label="Minimize dock"
          hidden={!open}
          onClick={() => store.minimize()}
        >
          Minimize
        </button>
        <button
          type="button"
          data-dock-part="maximize"
          aria-label={state.maximized ? "Restore dock" : "Maximize dock"}
          aria-pressed={state.maximized}
          onClick={toggleMaximize}
        >
          {state.maximized ? "Restore" : "Maximize"}
        </button>
        <button
          type="button"
          data-dock-part="restore"
          aria-label="Restore dock"
          hidden={open}
          onClick={() => store.restore()}
        >
          Restore
        </button>
      </div>
      <div data-dock-part="content" hidden={!open}>
        {children}
      </div>
    </section>
  );
}
