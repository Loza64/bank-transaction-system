# Bank Transaction System

Backend HTTP en Node.js + TypeScript (Express 5) para un sistema de transacciones bancarias:
cuentas, depósitos, retiros, transferencias, reversos e historial, sobre **PostgreSQL con Prisma 7**,
autenticación **JWT + refresh token rotativo** y control de acceso **RBAC**.

## Puesta en marcha

Requiere los contenedores externos `some-postgres` (red `postgres_network`, puerto 5432) y `redis-cache` (red `redis_network`, puerto 6379), con la base `bank_transaction_system` creada.

```bash
pnpm install
cp .env.example .env            # completa POSTGRES_*, REDIS_PASSWORD, JWT_ACCESS_SECRET y SEED_SUPER_ADMIN_PASSWORD
pnpm db:generate                # genera el cliente de Prisma en src/generated (no se versiona)
pnpm db:migrate                 # aplica las migraciones
pnpm db:seed                    # permisos, roles, bóveda interna y super administrador
pnpm dev                        # http://localhost:$PORT  ·  Swagger en /api-docs
```

Inicia sesión con `POST /api/auth/login` (`{ "identifier": "superadmin", "password": "<SEED_SUPER_ADMIN_PASSWORD>" }`)
y usa el `accessToken` como `Authorization: Bearer <token>`.

| Script | Función |
|---|---|
| `db:migrate` / `db:deploy` | Migraciones en desarrollo / producción |
| `db:seed` / `db:seed:prod` | Seeder con tsx / compilado (`node build/database/seed.js`) |
| `db:reset` | Borra la BD, reaplica migraciones (luego ejecuta `db:seed`) |
| `db:studio` | Prisma Studio |
| `docker:up` / `docker:down` | API en Docker, unida a las redes externas de Postgres y Redis (`external: true`) |
| `docker:seed` | Seeder dentro del contenedor de la API |
| `test`, `lint`, `typecheck`, `build` | Calidad y compilación |

## Organización

```text
prisma/
├── schema.prisma               # Modelo de datos
└── migrations/                 # SQL versionado (incluye CHECKs y trigger de inmutabilidad)
src/
├── app.ts / index.ts           # Express y arranque (valida env y conexión a la BD)
├── composition-root.ts         # Inyección de dependencias (Awilix)
├── database/                   # Cliente Prisma y seeder
├── interfaces/http/routes.ts   # Router raíz /api
├── modules/
│   ├── auth/                   # Login, registro, refresh, logout, perfil, cambio de contraseña
│   ├── user/                   # Gestión de usuarios por el personal
│   ├── role/                   # Roles y catálogo de permisos
│   ├── account/                # Cuentas, estados y extractos
│   ├── transaction/            # Libro mayor: depósitos, retiros, transferencias, reversos
│   └── health/                 # GET /api/health: estado de la API y de la BD
└── shared/auth/                # Catálogo RBAC, JWT, middlewares authenticate/authorize
```

Cada módulo sigue la plantilla: `domain/` (tipos y puertos), `application/` (servicio + DTOs con class-validator)
e `infrastructure/` (repositorio Prisma, controller y rutas con documentación Swagger).

## Modelo de datos

- **RBAC**: `users`, `roles`, `permissions`, `role_permissions`, según el diagrama, con soft delete en usuarios y roles.
- **sessions**: una fila por login. El refresh token solo se guarda como hash SHA-256.
- **accounts**: número de 12 dígitos con dígito verificador Luhn, tipo `CHECKING | SAVINGS | INTERNAL`, moneda ISO, saldo `DECIMAL(19,2)`, estado `ACTIVE | FROZEN | CLOSED`.
- **transactions** + **ledger_entries**: contabilidad de **partida doble**. Cada operación genera un asiento `DEBIT` y uno `CREDIT` por el mismo monto:

| Operación | DEBIT (resta) | CREDIT (suma) |
|---|---|---|
| Depósito | Bóveda interna | Cuenta del cliente |
| Retiro | Cuenta del cliente | Bóveda interna |
| Transferencia | Cuenta origen | Cuenta destino |
| Reverso | Espejo de la original | Espejo de la original |

Invariante: la suma de los saldos de **todas** las cuentas, incluida la bóveda, siempre es `0`.

### Garantías de consistencia

1. Cada operación corre en **una transacción de BD**: bloquea ambas cuentas con `SELECT … FOR UPDATE` (en orden de id, para evitar deadlocks), revalida estado, moneda y fondos, actualiza saldos con incrementos SQL y escribe los asientos. Si algo falla, se revierte todo.
2. **Idempotencia con Redis**: el header opcional `Idempotency-Key` (UUID recomendado) evita mover el dinero dos veces:
   - Redis guarda `idempotency:transactions:<userId>:<key>` con `SET NX`: mientras la operación corre queda en `processing` (60 s) y un reintento simultáneo recibe `409`; al terminar pasa a `completed` con el id de la transacción (TTL `IDEMPOTENCY_TTL_SECONDS`, 24 h) y los reintentos reciben la original (`200` + `Idempotent-Replayed: true`).
   - Se compara una huella (SHA-256 de tipo, monto, moneda y cuentas): la misma clave con otra operación da `422`. Si la operación falla, la clave se libera para poder reintentar.
   - Respaldo: la restricción UNIQUE `(initiated_by, idempotency_key)` en PostgreSQL. Si Redis no responde o la clave expiró, la API sigue siendo segura consultando la BD.
3. **Defensa en la BD**: `CHECK` de saldo no negativo (salvo cuentas INTERNAL), montos positivos y un trigger que impide `UPDATE` y `DELETE` sobre `ledger_entries`. Los errores se corrigen con reversos, nunca editando asientos.
4. Los montos viajan como **string decimal** (`"150.25"`), nunca como `number`, para evitar errores de coma flotante.

## RBAC

Los permisos siguen el formato `recurso:acción[:own]`. Sin sufijo, el permiso aplica a cualquier registro; con `:own`, solo a los propios del usuario. El catálogo vive en [`src/shared/auth/permissions.ts`](src/shared/auth/permissions.ts) y el seeder lo sincroniza con la BD.

| Rol | Para qué |
|---|---|
| `SUPER_ADMIN` | Acceso total. El seeder lo resincroniza con todos los permisos |
| `ADMIN` | Seguridad/TI: usuarios y roles. **No ve ni mueve dinero** (segregación de funciones) |
| `BRANCH_MANAGER` | Gerente de sucursal: opera, congela y cierra cuentas, y **aprueba reversos** |
| `TELLER` | Cajero: alta de clientes, apertura de cuentas, depósitos, retiros y transferencias |
| `AUDITOR` | Solo lectura de todo |
| `COMPLIANCE_OFFICER` | Cumplimiento (AML/KYC): consulta, congela cuentas y bloquea usuarios |
| `CUSTOMER` | Banca en línea: solo sus cuentas, sus movimientos y transferencias desde sus cuentas |

Reglas de seguridad:

- **Anti-escalamiento**: nadie puede otorgar permisos que no tiene, ni administrar a un usuario con más privilegios. Así un ADMIN no puede bloquear ni degradar a un SUPER_ADMIN. Los permisos `:own` no cuentan como privilegio.
- Los permisos se leen de la BD en cada petición: bloquear a un usuario, cambiarle el rol o desactivar un rol tiene efecto inmediato.
- `SUPER_ADMIN` y `CUSTOMER` son roles del sistema: no se renombran, desactivan ni eliminan.
- A quien no puede ver un recurso ajeno se le responde `404`, no `403`, para no revelar que existe.

## Endpoints (`/api`)

| Método y ruta | Permiso |
|---|---|
| `GET /health` | Público |
| `POST /auth/register` · `POST /auth/login` · `POST /auth/refresh` | Público (con rate limit) |
| `POST /auth/logout` · `POST /auth/logout-all` · `GET /auth/me` · `PUT /auth/me/password` | Autenticado |
| `GET/POST /users` · `GET/PATCH/DELETE /users/:id` | `users:*` |
| `PUT /users/:id/role` · `PATCH /users/:id/status` · `POST /users/:id/restore` | `roles:assign` · `users:block` · `users:delete` |
| `GET/POST /roles` · `GET/PATCH/DELETE /roles/:id` · `PUT /roles/:id/permissions` · `GET /permissions` | `roles:*` |
| `GET/POST /accounts` · `GET /accounts/:id` | `accounts:read[:own]` · `accounts:create[:own]` |
| `PATCH /accounts/:id/status` | `accounts:update-status` |
| `GET /accounts/:id/transactions` (extracto) | `transactions:read[:own]` |
| `POST /deposits` · `POST /withdrawals` | `transactions:deposit` · `transactions:withdraw` |
| `POST /transfers` | `transactions:transfer[:own]` |
| `GET /transactions` · `GET /transactions/:id` | `transactions:read[:own]` |
| `POST /transactions/:id/reversals` | `transactions:reverse` |

Convenciones REST: recursos en plural; `201` + header `Location` al crear; `204` al borrar; `PATCH` para cambios parciales y `PUT` para reemplazar. Respuestas `{ data }`; las listas usan `PaginatedResponseDto`: `{ data: [...], pagination: { page, pageSize, pageCount, total } }` (query `page`, `pageSize`). Errores `{ status, message }` con `400` (validación), `401`, `403`, `404`, `409` (conflicto) y `422` (regla de negocio, p. ej. fondos insuficientes).

## Pendiente / siguientes pasos sugeridos

- Detrás de un proxy o balanceador, configura `app.set('trust proxy', …)` para que el rate limit y la IP registrada en sesiones usen la IP real del cliente.
- Límites diarios y por operación, aprobación dual (maker-checker) para montos altos, bloqueo temporal tras N logins fallidos y MFA.
