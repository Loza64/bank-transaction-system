import { Router, type RequestHandler } from 'express';
import { authorize } from '../../../../shared/auth/auth.middleware';
import { PERMISSIONS as P } from '../../../../shared/auth/permissions';
import { validateDTO } from '../../../../shared/middlewares/validate-dto.middleware';
import { validateIdParam } from '../../../../shared/middlewares/validate-id-param.middleware';
import { validateQuery } from '../../../../shared/middlewares/validate-query.middleware';
import { SoftDeleteQueryDto } from '../../../../shared/pagination/pagination-query.dto';
import { CreateRoleDto, SetRolePermissionsDto, UpdateRoleDto } from '../../application/role.dto';
import { type RoleController } from './role.controller';

/**
 * @swagger
 * tags:
 *   - name: Roles
 *     description: Roles RBAC y sus permisos
 *
 * /api/roles:
 *   get:
 *     summary: Lista roles (paginado). Permiso roles:read
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: pageSize, schema: { type: integer, default: 10, maximum: 100 } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: deleted, schema: { type: boolean, default: false } }
 *     responses:
 *       200: { description: Página de roles }
 *   post:
 *     summary: Crea un rol. Permiso roles:create (solo con permisos que el actor tenga)
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateRoleDto' }
 *     responses:
 *       201: { description: Rol creado }
 *       403: { description: Intenta otorgar permisos que no tiene }
 *       409: { description: Nombre duplicado }
 *
 * /api/roles/{id}:
 *   get:
 *     summary: Obtiene un rol con sus permisos. Permiso roles:read
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       200: { description: Rol }
 *       404: { description: No existe }
 *   patch:
 *     summary: Renombra o activa/desactiva un rol. Permiso roles:update
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateRoleDto' }
 *     responses:
 *       200: { description: Rol actualizado }
 *   delete:
 *     summary: Elimina (soft delete) un rol sin usuarios. Permiso roles:delete
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     responses:
 *       204: { description: Eliminado }
 *       409: { description: Tiene usuarios asignados }
 *
 * /api/roles/{id}/permissions:
 *   put:
 *     summary: Reemplaza el conjunto de permisos del rol. Permiso roles:update
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     parameters: [{ in: path, name: id, required: true, schema: { type: integer } }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/SetRolePermissionsDto' }
 *     responses:
 *       200: { description: Rol con sus nuevos permisos }
 *
 * /api/permissions:
 *   get:
 *     summary: Catálogo de permisos disponibles. Permiso roles:read
 *     tags: [Roles]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Lista de permisos }
 */
export const buildRoleRouter = (controller: RoleController, authenticate: RequestHandler): Router => {
  const router = Router();
  router.use(authenticate);
  router.param('id', validateIdParam);

  router.get('/', authorize(P.ROLES_READ), validateQuery(SoftDeleteQueryDto), controller.list);
  router.post('/', authorize(P.ROLES_CREATE), validateDTO(CreateRoleDto), controller.create);
  router.get('/:id', authorize(P.ROLES_READ), controller.getById);
  router.patch('/:id', authorize(P.ROLES_UPDATE), validateDTO(UpdateRoleDto), controller.update);
  router.put('/:id/permissions', authorize(P.ROLES_UPDATE), validateDTO(SetRolePermissionsDto), controller.setPermissions);
  router.delete('/:id', authorize(P.ROLES_DELETE), controller.remove);

  return router;
};

export const buildPermissionRouter = (controller: RoleController, authenticate: RequestHandler): Router => {
  const router = Router();
  router.use(authenticate);
  router.get('/', authorize(P.ROLES_READ), controller.listPermissions);
  return router;
};
