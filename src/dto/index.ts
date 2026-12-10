/**
 * DTO Projections module.
 *
 * Exports pure projection functions and their associated DTO types.
 */
export { projectPublic, projectAdmin } from "./projections.js";
export type {
  PublicTenantDTO,
  PublicPageDTO,
  PublicSectionDTO,
  AdminTenantDTO,
} from "./projections.js";
