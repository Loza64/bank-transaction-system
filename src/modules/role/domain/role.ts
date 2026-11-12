export interface PermissionRecord {
  id: number;
  name: string;
  title: string | null;
}

export interface RoleRecord {
  id: number;
  name: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  permissions: PermissionRecord[];
}

export const effectivePermissions = (
  role: { active: boolean; deletedAt: Date | null; permissions: { name: string }[] } | null,
): string[] =>
  role && role.active && !role.deletedAt ? role.permissions.map((permission) => permission.name) : [];

export const toRoleResponse = (role: RoleRecord) => ({
  id: role.id,
  name: role.name,
  active: role.active,
  createdAt: role.createdAt,
  updatedAt: role.updatedAt,
  deletedAt: role.deletedAt,
  permissions: role.permissions,
});
