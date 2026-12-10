/**
 * Ports module barrel — provider-independent data contracts.
 *
 * Architecture: root owns minimal Database and Content Ports.
 */
export type {
  DatabasePort,
  DatabaseDocumentTransaction,
  DocumentResult,
  CollectionResult,
  CollectionQuery,
  QueryFilter,
  QueryOperator,
} from "./database-port.js";

export type { ContentPort, ContentResult } from "./content-port.js";

export type { StoragePort, StoredObject } from "./storage-port.js";

export type { MailPort, MailMessage, MailAttachment } from "./mail-port.js";
