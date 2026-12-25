import { useRef, useState } from "react";
import type { DockDataSourcePort, DockErrorCode, DockTrace } from "../../dock/contracts.js";
import { resolveDockSlots, type DockSlotKeyboardEvent, type DockSlots } from "./slots.js";

export interface DockSessionMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

export const DOCK_SESSION_ERROR_MESSAGES: Record<DockErrorCode, string> = {
  not_configured: "No test target configured",
  unavailable: "The test target is unavailable",
  timeout: "The test target timed out",
  rate_limited: "Rate limit reached. Try again later",
  invalid_input: "The message is invalid",
  forbidden: "You are not allowed to run this test",
};

export interface DockSessionProps {
  dataSource: DockDataSourcePort;
  unitId?: string | null;
  sessionId: string;
  initialMessages?: readonly DockSessionMessage[];
  badge?: string;
  disabled?: boolean;
  slots?: DockSlots;
  onTrace?: (trace: DockTrace) => void;
  onError?: (code: DockErrorCode) => void;
  ariaLabel?: string;
}

function readSourceBadge(dataSource: DockDataSourcePort): string | undefined {
  const candidate = (dataSource as DockDataSourcePort & { badge?: unknown }).badge;
  return typeof candidate === "string" ? candidate : undefined;
}

/**
 * Simulated browser-session chat. Messages live in component state only, so a reload clears
 * them. The pane sends through the port and never sees a credential or a transport.
 */
export function DockSession({
  dataSource,
  unitId,
  sessionId,
  initialMessages = [],
  badge,
  disabled = false,
  slots,
  onTrace,
  onError,
  ariaLabel = "Session",
}: DockSessionProps) {
  const { Button, TextArea } = resolveDockSlots(slots);
  const [messages, setMessages] = useState<DockSessionMessage[]>(() => [...initialMessages]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [errorCode, setErrorCode] = useState<DockErrorCode | null>(null);
  const sequence = useRef(initialMessages.length);

  const badgeText = badge ?? readSourceBadge(dataSource);
  const canSend = !disabled && !pending && Boolean(unitId) && draft.trim().length > 0;

  function nextMessageId(): string {
    sequence.current += 1;
    return `session-message-${sequence.current}`;
  }

  function send(): void {
    const text = draft.trim();
    if (!text || pending || disabled || !unitId) return;

    setMessages((current) => [...current, { id: nextMessageId(), role: "user", text }]);
    setDraft("");
    setPending(true);
    setErrorCode(null);

    void dataSource
      .run({ unitId, sessionId, text })
      .then((result) => {
        if (result.kind === "ok") {
          setMessages((current) => [
            ...current,
            { id: nextMessageId(), role: "assistant", text: result.trace.reply.text },
          ]);
          onTrace?.(result.trace);
          return;
        }
        setErrorCode(result.code);
        onError?.(result.code);
      })
      .catch(() => {
        setErrorCode("unavailable");
        onError?.("unavailable");
      })
      .finally(() => setPending(false));
  }

  function onComposerKeyDown(event: DockSlotKeyboardEvent): void {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    send();
  }

  return (
    <section data-dock-part="session" aria-label={ariaLabel} aria-busy={pending}>
      {badgeText ? (
        <p data-dock-part="session-badge" role="status">
          {badgeText}
        </p>
      ) : null}
      <ol data-dock-part="message-log" aria-live="polite" aria-relevant="additions">
        {messages.map((message) => (
          <li key={message.id} data-dock-part="message" data-role={message.role}>
            {message.text}
          </li>
        ))}
      </ol>
      {errorCode ? (
        <p data-dock-part="session-error" role="alert">
          {DOCK_SESSION_ERROR_MESSAGES[errorCode]}
        </p>
      ) : null}
      <form
        data-dock-part="composer"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <TextArea
          aria-label="Message"
          placeholder="Type a message"
          rows={2}
          maxLength={1000}
          value={draft}
          onValueChange={setDraft}
          onKeyDown={onComposerKeyDown}
          disabled={disabled || !unitId}
        />
        <Button type="submit" disabled={!canSend}>
          Send
        </Button>
      </form>
    </section>
  );
}
