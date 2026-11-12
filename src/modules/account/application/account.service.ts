import { hasPermission, type AuthUser } from '../../../shared/auth/auth-user';
import { type Permission, PERMISSIONS } from '../../../shared/auth/permissions';
import { AppError } from '../../../shared/errors/AppError';
import { type LedgerRepository } from '../../transaction/domain/ledger.repository';
import { type StatementLine } from '../../transaction/domain/transaction';
import { type UserRepository } from '../../user/domain/user.repository';
import { type AccountRecord, generateAccountNumber } from '../domain/account';
import { type AccountRepository } from '../domain/account.repository';
import { type AccountQueryDto, type DateRangeQueryDto, type OpenAccountDto, type UpdateAccountStatusDto } from './account.dto';
import { type Pagination } from '../../../shared/pagination/pagination.types';

const MAX_ACCOUNT_NUMBER_ATTEMPTS = 5;

export class AccountService {
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly userRepository: UserRepository,
    private readonly ledgerRepository: LedgerRepository,
  ) {}

  async open(actor: AuthUser, dto: OpenAccountDto): Promise<AccountRecord> {
    const ownerId = this.resolveOwnerForOpening(actor, dto.userId);

    const owner = await this.userRepository.findById(ownerId);
    if (!owner) {
      throw new AppError('Titular no encontrado', 404);
    }
    if (owner.blocked) {
      throw new AppError('No se pueden abrir cuentas a un usuario bloqueado', 422);
    }
    if (!(await this.accountRepository.findInternalByCurrency(dto.currency))) {
      throw new AppError(`Moneda no soportada: ${dto.currency}`, 422);
    }

    return this.createWithUniqueNumber(ownerId, dto);
  }

  async list(actor: AuthUser, query: AccountQueryDto): Promise<Pagination<AccountRecord>> {
    if (hasPermission(actor, PERMISSIONS.ACCOUNTS_READ)) {
      return this.accountRepository.list(query);
    }
    if (query.type === 'INTERNAL') {
      throw new AppError('No tienes permiso para consultar cuentas internas', 403);
    }
    return this.accountRepository.list({ ...query, userId: actor.id });
  }

  getById(actor: AuthUser, id: number): Promise<AccountRecord> {
    return this.getAccessible(actor, id, PERMISSIONS.ACCOUNTS_READ, PERMISSIONS.ACCOUNTS_READ_OWN);
  }

  async statement(actor: AuthUser, id: number, query: DateRangeQueryDto): Promise<Pagination<StatementLine>> {
    await this.getAccessible(actor, id, PERMISSIONS.TRANSACTIONS_READ, PERMISSIONS.TRANSACTIONS_READ_OWN);
    return this.ledgerRepository.statement(id, query);
  }

  async updateStatus(id: number, dto: UpdateAccountStatusDto): Promise<AccountRecord> {
    const account = await this.accountRepository.findById(id);
    if (!account) {
      throw new AppError('Cuenta no encontrada', 404);
    }
    if (account.type === 'INTERNAL') {
      throw new AppError('Las cuentas internas del banco no se gestionan por la API', 422);
    }
    if (account.status === 'CLOSED') {
      throw new AppError('Una cuenta cerrada no se puede reabrir', 409);
    }
    if (account.status === dto.status) {
      return account;
    }

    if (dto.status === 'CLOSED') {
      const closed = await this.accountRepository.closeIfZeroBalance(id);
      if (!closed) {
        throw new AppError('Para cerrar la cuenta su saldo debe ser 0.00', 422);
      }
      return closed;
    }

    const updated = await this.accountRepository.updateStatus(id, dto.status);
    if (!updated) {
      throw new AppError('Una cuenta cerrada no se puede reabrir', 409);
    }
    return updated;
  }

  private resolveOwnerForOpening(actor: AuthUser, requestedUserId?: number): number {
    if (hasPermission(actor, PERMISSIONS.ACCOUNTS_CREATE)) {
      return requestedUserId ?? actor.id;
    }
    if (requestedUserId !== undefined && requestedUserId !== actor.id) {
      throw new AppError('Solo puedes abrir cuentas a tu nombre', 403);
    }
    return actor.id;
  }

  private async getAccessible(
    actor: AuthUser,
    id: number,
    anyPermission: Permission,
    ownPermission: Permission,
  ): Promise<AccountRecord> {
    const account = await this.accountRepository.findById(id);
    const canSee =
      account &&
      (hasPermission(actor, anyPermission) || (hasPermission(actor, ownPermission) && account.userId === actor.id));

    if (!canSee) {
      throw new AppError('Cuenta no encontrada', 404);
    }
    return account;
  }

  private async createWithUniqueNumber(ownerId: number, dto: OpenAccountDto): Promise<AccountRecord> {
    for (let attempt = 1; attempt <= MAX_ACCOUNT_NUMBER_ATTEMPTS; attempt++) {
      const number = generateAccountNumber();
      if (!(await this.accountRepository.findByNumber(number))) {
        return this.accountRepository.create({ number, userId: ownerId, type: dto.type, currency: dto.currency });
      }
    }
    throw new Error('No se pudo generar un número de cuenta único');
  }
}
