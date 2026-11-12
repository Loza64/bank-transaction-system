import { type Request, type Response } from 'express';
import { getAuthUser } from '../../../../shared/auth/auth-user';
import { toAccountResponse } from '../../domain/account';
import { type AccountService } from '../../application/account.service';
import {
  type AccountQueryDto,
  type DateRangeQueryDto,
  type OpenAccountDto,
  type UpdateAccountStatusDto,
} from '../../application/account.dto';
import { PaginationParser } from '../../../../shared/pagination/pagination.parser';
import { mapPagination } from '../../../../shared/pagination/pagination.types';

export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  open = async (req: Request, res: Response): Promise<void> => {
    const account = await this.accountService.open(getAuthUser(req), req.body as OpenAccountDto);
    res.status(201).location(`${req.baseUrl}/${account.id}`).json({ data: toAccountResponse(account) });
  };

  list = async (req: Request, res: Response): Promise<void> => {
    const page = await this.accountService.list(getAuthUser(req), req.validatedQuery as AccountQueryDto);
    res.status(200).json(new PaginationParser(mapPagination(page, toAccountResponse)));
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const account = await this.accountService.getById(getAuthUser(req), Number(req.params.id));
    res.status(200).json({ data: toAccountResponse(account) });
  };

  statement = async (req: Request, res: Response): Promise<void> => {
    const page = await this.accountService.statement(
      getAuthUser(req),
      Number(req.params.id),
      req.validatedQuery as DateRangeQueryDto,
    );
    res.status(200).json(new PaginationParser(page));
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const account = await this.accountService.updateStatus(Number(req.params.id), req.body as UpdateAccountStatusDto);
    res.status(200).json({ data: toAccountResponse(account) });
  };
}
