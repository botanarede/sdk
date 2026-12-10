/**
 * CLI module barrel — scaffold service exports.
 *
 * Architecture: CLI scaffold exports the service for programmatic use.
 * The bin entry is a thin coordinator that delegates here.
 */
export { scaffoldProject, SDK_PACKAGE_NAME, CLI_BIN_NAME } from "./scaffold.js";
export type { ScaffoldDependencies } from "./scaffold.js";
export type {
  TemplateId,
  ScaffoldConfig,
  ScaffoldResult,
  ScaffoldSuccess,
  ScaffoldFailure,
  ScaffoldFailureCode,
} from "./scaffold-types.js";
