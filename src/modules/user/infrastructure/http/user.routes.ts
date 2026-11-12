import { Router, type RequestHandler } from 'express';
import { authorize } from '../../../../shared/auth/auth.middleware';
import { PERMISSIONS as P } from '../../../../shared/auth/permissions';
import { validateDTO } from '../../../../shared/middlewares/validate-dto.middleware';
import { validateIdParam } from '../../../../shared/middlewares/validate-id-param.middleware';
import { validateQuery } from '../../../../shared/middlewares/validate-query.middleware';
import { SoftDeleteQueryDto } from '../../../../shared/pagination/pagination-query.dto';
import { AssignRoleDto, CreateUserDto, UpdateUserDto, UpdateUserStatusDto } from '../../application/user.dto';
import { type UserController } from './user.controller';

/**
 * @swagger
 * tags:
 *   - name: Users
 *     description: Gestión de usuarios por el personal del banco
 *
 * /api/users:
 *   get:
 *     summary: Lista usuarios (paginado, búsqueda, eliminados). Permiso users:read
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 10, maximum: 100 } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: deleted, schema: { type: boolean, default: false } }
 *     responses:
 *       200: { description: Página de usuarios }
 *   post:
 *     summary: Registra un usuario (CUSTOMER por defecto). Permiso users:create (+ roles:assign si envía roleId)
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateUserDto' }
 *     responses:
 *       201: { description: Usuario creado (header Location) }
 *       409: { description: Username o email duplicado }
 *
 * /api/users/{id}:
 *   get:
 *     summary: Obtiene un usuario. Permiso users:read
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Usuario }
 *       404: { description: No existe }
 *   patch:
 *     summary: Edita datos personales. Permiso users:update
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateUserDto' }
 *     responses:
 *       200: { description: Usuario actualizado }
 *   delete:
 *     summary: Elimina (soft delete) y cierra sus sesiones. Permiso users:delete
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       204: { description: Eliminado }
 *
 * /api/users/{id}/role:
 *   put:
 *     summary: Asigna (o quita con null) el rol del usuario. Permiso roles:assign
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/AssignRoleDto' }
 *     responses:
 *       200: { description: Usuario con su nuevo rol }
 *       403: { description: El rol tiene permisos que el actor no tiene }
 *
 * /api/users/{id}/status:
 *   patch:
 *     summary: Bloquea o desbloquea. Bloquear cierra sus sesiones. Permiso users:block
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateUserStatusDto' }
 *     responses:
 *       200: { description: Usuario actualizado }
 *
 * /api/users/{id}/restore:
 *   post:
 *     summary: Restaura un usuario eliminado. Permiso users:delete
 *     tags: [Users]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Usuario restaurado }
 */
export const buildUserRouter = (controller: UserController, authenticate: RequestHandler): Router => {
  const router = Router();
  router.use(authenticate);
  router.param('id', validateIdParam);

  router.get('/', authorize(P.USERS_READ), validateQuery(SoftDeleteQueryDto), controller.list);
  router.post('/', authorize(P.USERS_CREATE), validateDTO(CreateUserDto), controller.create);
  router.get('/:id', authorize(P.USERS_READ), controller.getById);
  router.patch('/:id', authorize(P.USERS_UPDATE), validateDTO(UpdateUserDto), controller.update);
  router.delete('/:id', authorize(P.USERS_DELETE), controller.remove);
  router.put('/:id/role', authorize(P.ROLES_ASSIGN), validateDTO(AssignRoleDto), controller.assignRole);
  router.patch('/:id/status', authorize(P.USERS_BLOCK), validateDTO(UpdateUserStatusDto), controller.updateStatus);
  router.post('/:id/restore', authorize(P.USERS_DELETE), controller.restore);

  return router;
};
