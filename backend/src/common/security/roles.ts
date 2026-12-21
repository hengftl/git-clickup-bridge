import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';

export const MIN_ROLE_KEY = 'minRole';

const ROLE_RANK: Record<Role, number> = {
  [Role.VIEWER]: 1,
  [Role.DEVELOPER]: 2,
  [Role.ADMIN]: 3,
};

/** Whether `role` is at least `required` (VIEWER < DEVELOPER < ADMIN). */
export function hasRole(role: Role, required: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[required];
}

/**
 * Lowest role allowed to call a route. Without it, read requests (GET/HEAD) need VIEWER and
 * everything else needs ADMIN, so a new endpoint is admin-only until someone opens it up.
 */
export const MinRole = (role: Role) => SetMetadata(MIN_ROLE_KEY, role);

export function defaultMinRole(method: string): Role {
  return ['GET', 'HEAD'].includes(method.toUpperCase()) ? Role.VIEWER : Role.ADMIN;
}

/**
 * Who made a request: a signed-in user, a script using API_AUTH_TOKEN (acts as admin), or
 * anyone when no authentication is configured at all (local development).
 */
export interface AuthPrincipal {
  kind: 'user' | 'api-token' | 'anonymous';
  role: Role;
  userId?: string;
  githubLogin?: string;
  name?: string | null;
  avatarUrl?: string | null;
}
