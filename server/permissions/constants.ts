/**
 * Permission keys. Single source of truth is lib/constants/permissions.ts,
 * which the seed writes to the Permission table; this module only re-exports
 * it under the name used by server code.
 */
export {
  PERMISSIONS as Permissions,
  type PermissionKey,
} from "@/lib/constants/permissions";
