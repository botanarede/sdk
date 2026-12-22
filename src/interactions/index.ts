/**
 * Interactions entry point — `@botanarede/sdk/interactions`.
 *
 * Framework-free interaction utilities: native dialog modal helpers and focus management.
 * This entry imports only DOM types — no framework and no `node:` built-in — so a future
 * `/vue` or `/angular` adapter is a thin layer over this same core.
 */

export { nativeDialogModalPort, openModal, closeModal } from "./modal.js";

export type { ModalOptions, ModalHandle, ModalPort } from "./modal.js";

export { moveFocusTo } from "./focus.js";
