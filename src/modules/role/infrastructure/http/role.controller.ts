import { type Request, type Response } from 'express';
import { getAuthUser } from '../../../../shared/auth/auth-user';
import { type SoftDeleteQueryDto } from '../../../../shared/pagination/pagination-query.dto';
import { toRoleResponse } from '../../domain/role';
import { type RoleService } from '../../application/role.service';
import { type CreateRoleDto, type SetRolePermissionsDto, type UpdateRoleDto } from '../../application/role.dto';
import { PaginationParser } from '../../../../shared/pagination/pagination.parser';
import { mapPagination } from '../../../../shared/pagination/pagination.types';

export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const page = await this.roleService.list(req.validatedQuery as SoftDeleteQueryDto);
    res.status(200).json(new PaginationParser(mapPagination(page, toRoleResponse)));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const role = await this.roleService.getById(Number(req.params.id));
    res.status(200).json({ data: toRoleResponse(role) });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const role = await this.roleService.create(getAuthUser(req), req.body as CreateRoleDto);
    res.status(201).location(`${req.baseUrl}/${role.id}`).json({ data: toRoleResponse(role) });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const role = await this.roleService.update(getAuthUser(req), Number(req.params.id), req.body as UpdateRoleDto);
    res.status(200).json({ data: toRoleResponse(role) });
  };

  setPermissions = async (req: Request, res: Response): Promise<void> => {
    const role = await this.roleService.setPermissions(
      getAuthUser(req),
      Number(req.params.id),
      req.body as SetRolePermissionsDto,
    );
    res.status(200).json({ data: toRoleResponse(role) });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    await this.roleService.remove(getAuthUser(req), Number(req.params.id));
    res.status(204).end();
  };

  listPermissions = async (_req: Request, res: Response): Promise<void> => {
    res.status(200).json({ data: await this.roleService.listPermissions() });
  };
}
