/**
 * MailPort — provider-independent contract for outbound mail dispatch.
 *
 * Root owns this minimal Port. Local and test runs use the recording fake
 * (`server/mail/recording-mail-adapter.ts`), which never performs a real
 * network call: local and test runs never send real mail. The production
 * adapter is selected by environment in the host's composition root;
 * handlers never depend on the provider directly.
 *
 * Architecture: inward dependencies; ports only where a swap is
 * foreseen (mail is one of the six listed ports).
 */

/** A single mail message to dispatch. */
export interface MailMessage {
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly htmlBody: string;
  readonly textBody?: string;
  /** Plain mailbox; never from a visitor without validation. */
  readonly replyTo?: string;
  readonly attachments?: readonly MailAttachment[];
}

/** A mail attachment, base64-encoded content (mirrors a common mail-provider payload shape). */
export interface MailAttachment {
  readonly name: string;
  readonly contentBase64: string;
  readonly contentType: string;
}

/**
 * Provider-independent mail dispatch contract.
 *
 * Adapters reject with an error that carries a reason and an HTTP status
 * only, never provider text, addresses or secrets.
 */
export interface MailPort {
  /**
   * Send `message`. Resolves once the message has been accepted by the
   * adapter (queued in the recording fake; accepted by the provider API in
   * a production adapter).
   * @throws {MailSendError} when the adapter cannot deliver the message.
   */
  send(message: MailMessage): Promise<void>;
}
