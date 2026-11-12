export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  USERS_BLOCK: 'users:block',

  ROLES_READ: 'roles:read',
  ROLES_CREATE: 'roles:create',
  ROLES_UPDATE: 'roles:update',
  ROLES_DELETE: 'roles:delete',
  ROLES_ASSIGN: 'roles:assign',

  ACCOUNTS_READ: 'accounts:read',
  ACCOUNTS_READ_OWN: 'accounts:read:own',
  ACCOUNTS_CREATE: 'accounts:create',
  ACCOUNTS_CREATE_OWN: 'accounts:create:own',
  ACCOUNTS_UPDATE_STATUS: 'accounts:update-status',

  TRANSACTIONS_READ: 'transactions:read',
  TRANSACTIONS_READ_OWN: 'transactions:read:own',
  TRANSACTIONS_DEPOSIT: 'transactions:deposit',
  TRANSACTIONS_WITHDRAW: 'transactions:withdraw',
  TRANSACTIONS_TRANSFER: 'transactions:transfer',
  TRANSACTIONS_TRANSFER_OWN: 'transactions:transfer:own',
  TRANSACTIONS_REVERSE: 'transactions:reverse',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: readonly Permission[] = Object.values(PERMISSIONS);

export const PERMISSION_TITLES: Record<Permission, string> = {
  'users:read': 'Consultar usuarios',
  'users:create': 'Registrar usuarios',
  'users:update': 'Editar datos de usuarios',
  'users:delete': 'Eliminar y restaurar usuarios',
  'users:block': 'Bloquear y desbloquear usuarios',

  'roles:read': 'Consultar roles y permisos',
  'roles:create': 'Crear roles',
  'roles:update': 'Editar roles y sus permisos',
  'roles:delete': 'Eliminar roles',
  'roles:assign': 'Asignar roles a usuarios',

  'accounts:read': 'Consultar cualquier cuenta',
  'accounts:read:own': 'Consultar cuentas propias',
  'accounts:create': 'Abrir cuentas para cualquier cliente',
  'accounts:create:own': 'Abrir cuentas propias',
  'accounts:update-status': 'Congelar, reactivar y cerrar cuentas',

  'transactions:read': 'Consultar cualquier transacción',
  'transactions:read:own': 'Consultar transacciones propias',
  'transactions:deposit': 'Registrar depósitos en ventanilla',
  'transactions:withdraw': 'Registrar retiros en ventanilla',
  'transactions:transfer': 'Transferir entre cualquier cuenta',
  'transactions:transfer:own': 'Transferir desde cuentas propias',
  'transactions:reverse': 'Reversar transacciones',
};

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  BRANCH_MANAGER: 'BRANCH_MANAGER',
  TELLER: 'TELLER',
  AUDITOR: 'AUDITOR',
  COMPLIANCE_OFFICER: 'COMPLIANCE_OFFICER',
  CUSTOMER: 'CUSTOMER',
} as const;

export type SystemRole = (typeof ROLES)[keyof typeof ROLES];

const P = PERMISSIONS;

export const DEFAULT_ROLE_PERMISSIONS: Record<SystemRole, readonly Permission[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,

  ADMIN: [
    P.USERS_READ, P.USERS_CREATE, P.USERS_UPDATE, P.USERS_DELETE, P.USERS_BLOCK,
    P.ROLES_READ, P.ROLES_CREATE, P.ROLES_UPDATE, P.ROLES_DELETE, P.ROLES_ASSIGN,
  ],

  BRANCH_MANAGER: [
    P.USERS_READ, P.USERS_CREATE, P.USERS_UPDATE, P.USERS_BLOCK,
    P.ROLES_READ, P.ROLES_ASSIGN,
    P.ACCOUNTS_READ, P.ACCOUNTS_CREATE, P.ACCOUNTS_UPDATE_STATUS,
    P.TRANSACTIONS_READ, P.TRANSACTIONS_DEPOSIT, P.TRANSACTIONS_WITHDRAW,
    P.TRANSACTIONS_TRANSFER, P.TRANSACTIONS_REVERSE,
  ],

  TELLER: [
    P.USERS_READ, P.USERS_CREATE,
    P.ACCOUNTS_READ, P.ACCOUNTS_CREATE,
    P.TRANSACTIONS_READ, P.TRANSACTIONS_DEPOSIT, P.TRANSACTIONS_WITHDRAW, P.TRANSACTIONS_TRANSFER,
  ],

  AUDITOR: [P.USERS_READ, P.ROLES_READ, P.ACCOUNTS_READ, P.TRANSACTIONS_READ],

  COMPLIANCE_OFFICER: [
    P.USERS_READ, P.USERS_BLOCK,
    P.ACCOUNTS_READ, P.ACCOUNTS_UPDATE_STATUS,
    P.TRANSACTIONS_READ,
  ],

  CUSTOMER: [
    P.ACCOUNTS_READ_OWN, P.ACCOUNTS_CREATE_OWN,
    P.TRANSACTIONS_READ_OWN, P.TRANSACTIONS_TRANSFER_OWN,
  ],
};

export const PROTECTED_ROLES: readonly string[] = [ROLES.SUPER_ADMIN, ROLES.CUSTOMER];

export const DEFAULT_CUSTOMER_ROLE = ROLES.CUSTOMER;

export const isKnownPermission = (name: string): name is Permission =>
  (ALL_PERMISSIONS as readonly string[]).includes(name);
