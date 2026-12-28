/**
 * The shape of a text catalogue (`key -> string`): one key pattern, shared by the `/text` functions that write the
 * keys and the published text file contract that reads them back.
 */
import { z } from "zod";

const KEY_PATTERN = /^(?:site\.|page:|ui\.)[A-Za-z0-9_.~%:@#/[\]-]*$/;
const MAX_KEY_LENGTH = 1024;

export const TextCatalogueSchema = z.record(z.string().max(MAX_KEY_LENGTH).regex(KEY_PATTERN), z.string());

export type TextCatalogue = z.infer<typeof TextCatalogueSchema>;
