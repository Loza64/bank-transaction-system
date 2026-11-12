import { type Request, type Response } from 'express';
import { getAuthUser } from '../../../../shared/auth/auth-user';
import { type SoftDeleteQueryDto } from '../../../../shared/pagination/pagination-query.dto';
import { toUserResponse } from '../../domain/user';
import { type UserService } from '../../application/user.service';
import {
  type AssignRoleDto,
  type CreateUserDto,
  type UpdateUserDto,
  type UpdateUserStatusDto,
} from '../../application/user.dto';
import { PaginationParser } from '../../../../shared/pagination/pagination.parser';
import { mapPagination } from '../../../../shared/pagination/pagination.types';

export class UserController {
  constructor(private readonly userService: UserService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const page = await this.userService.list(req.validatedQuery as SoftDeleteQueryDto);
    res.status(200).json(new PaginationParser(mapPagination(page, toUserResponse)));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const user = await this.userService.getById(Number(req.params.id));
    res.status(200).json({ data: toUserResponse(user) });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const user = await this.userService.create(getAuthUser(req), req.body as CreateUserDto);
    res.status(201).location(`${req.baseUrl}/${user.id}`).json({ data: toUserResponse(user) });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const user = await this.userService.update(getAuthUser(req), Number(req.params.id), req.body as UpdateUserDto);
    res.status(200).json({ data: toUserResponse(user) });
  };

  assignRole = async (req: Request, res: Response): Promise<void> => {
    const user = await this.userService.assignRole(getAuthUser(req), Number(req.params.id), req.body as AssignRoleDto);
    res.status(200).json({ data: toUserResponse(user) });
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const { blocked } = req.body as UpdateUserStatusDto;
    const user = await this.userService.setBlocked(getAuthUser(req), Number(req.params.id), blocked);
    res.status(200).json({ data: toUserResponse(user) });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    await this.userService.remove(getAuthUser(req), Number(req.params.id));
    res.status(204).end();
  };

  restore = async (req: Request, res: Response): Promise<void> => {
    const user = await this.userService.restore(getAuthUser(req), Number(req.params.id));
    res.status(200).json({ data: toUserResponse(user) });
  };
}
