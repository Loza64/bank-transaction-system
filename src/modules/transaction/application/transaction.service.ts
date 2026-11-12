import { hasPermission, type AuthUser } from '../../../shared/auth/auth-user';
import { PERMISSIONS } from '../../../shared/auth/permissions';
import { AppError } from '../../../shared/errors/AppError';
import { normalizeAmount } from '../../../shared/utils/money.util';
import { type AccountRecord, isValidAccountNumber } from '../../account/domain/account';
import { type AccountRepository } from '../../account/domain/account.repository';
import { type IdempotencyRecord, type IdempotencyStore } from '../domain/idempotency.store';
import { type LedgerRepository } from '../domain/ledger.repository';
import {
  creditEntry,
  debitEntry,
  DuplicateIdempotencyKeyError,
  type PostingCommand,
  postingFingerprint,
  touchesOwner,
  type TransactionListParams,
  type TransactionRecord,
} from '../domain/transaction';
import {
  type DepositDto,
  type ReversalDto,
  type TransactionQueryDto,
  type TransferDto,
  type WithdrawalDto,
} from './transaction.dto';
import { type Pagination } from '../../../shared/pagination/pagination.types';

export interface PostingResult {
  transaction: TransactionRecord;
  replayed: boolean;
}

type PostingDraft = Omit<PostingCommand, 'initiatedById' | 'idempotencyKey'>;

export class TransactionService {
  constructor(
    private readonly ledgerRepository: LedgerRepository,
    private readonly accountRepository: AccountRepository,
    private readonly idempotencyStore: IdempotencyStore,
  ) {}

  async deposit(actor: AuthUser, dto: DepositDto, idempotencyKey?: string): Promise<PostingResult> {
    const account = await this.getCustomerAccount(dto.accountNumber);
    const vault = await this.getVault(account.currency);

    return this.execute(actor, idempotencyKey, {
      type: 'DEPOSIT',
      amount: dto.amount,
      currency: account.currency,
      description: dto.description ?? null,
      debitAccountId: vault.id,
      creditAccountId: account.id,
    });
  }

  async withdraw(actor: AuthUser, dto: WithdrawalDto, idempotencyKey?: string): Promise<PostingResult> {
    const account = await this.getCustomerAccount(dto.accountNumber);
    const vault = await this.getVault(account.currency);

    return this.execute(actor, idempotencyKey, {
      type: 'WITHDRAWAL',
      amount: dto.amount,
      currency: account.currency,
      description: dto.description ?? null,
      debitAccountId: account.id,
      creditAccountId: vault.id,
    });
  }

  async transfer(actor: AuthUser, dto: TransferDto, idempotencyKey?: string): Promise<PostingResult> {
    if (dto.sourceAccountNumber === dto.destinationAccountNumber) {
      throw new AppError('La cuenta de origen y destino no pueden ser la misma', 422);
    }

    const source = await this.getCustomerAccount(dto.sourceAccountNumber, 'origen');
    const canTransferFromAny = hasPermission(actor, PERMISSIONS.TRANSACTIONS_TRANSFER);
    const ownsSource = hasPermission(actor, PERMISSIONS.TRANSACTIONS_TRANSFER_OWN) && source.userId === actor.id;
    if (!canTransferFromAny && !ownsSource) {
      throw new AppError('Solo puedes transferir desde tus propias cuentas', 403);
    }

    const destination = await this.getCustomerAccount(dto.destinationAccountNumber, 'destino');
    if (source.currency !== destination.currency) {
      throw new AppError(
        `No se puede transferir entre monedas distintas (${source.currency} -> ${destination.currency})`,
        422,
      );
    }

    return this.execute(actor, idempotencyKey, {
      type: 'TRANSFER',
      amount: dto.amount,
      currency: source.currency,
      description: dto.description ?? null,
      debitAccountId: source.id,
      creditAccountId: destination.id,
    });
  }

  async reverse(actor: AuthUser, transactionId: number, dto: ReversalDto, idempotencyKey?: string): Promise<PostingResult> {
    const original = await this.ledgerRepository.findById(transactionId);
    if (!original) {
      throw new AppError('Transacción no encontrada', 404);
    }
    if (original.type === 'REVERSAL') {
      throw new AppError('Un reverso no se puede reversar', 422);
    }
    if (original.status === 'REVERSED') {
      throw new AppError('La transacción ya fue reversada', 409);
    }

    const debited = debitEntry(original);
    const credited = creditEntry(original);
    if (!debited || !credited) {
      throw new Error(`La transacción ${original.id} no tiene sus dos asientos contables`);
    }

    return this.execute(actor, idempotencyKey, {
      type: 'REVERSAL',
      amount: original.amount,
      currency: original.currency,
      description: `Reverso de ${original.reference}: ${dto.reason}`.slice(0, 255),
      debitAccountId: credited.accountId,
      creditAccountId: debited.accountId,
      reversalOfId: original.id,
    });
  }

  async list(actor: AuthUser, query: TransactionQueryDto): Promise<Pagination<TransactionRecord>> {
    const canReadAll = hasPermission(actor, PERMISSIONS.TRANSACTIONS_READ);
    const params: TransactionListParams = {
      page: query.page,
      pageSize: query.pageSize,
      type: query.type,
      from: query.from,
      to: query.to,
      ...(canReadAll ? {} : { accountOwnerId: actor.id }),
    };

    if (query.accountNumber) {
      const account = await this.accountRepository.findByNumber(query.accountNumber);
      if (!account || (!canReadAll && account.userId !== actor.id)) {
        throw new AppError('Cuenta no encontrada', 404);
      }
      params.accountId = account.id;
    }

    return this.ledgerRepository.list(params);
  }

  async getById(actor: AuthUser, id: number): Promise<TransactionRecord> {
    const transaction = await this.ledgerRepository.findById(id);
    const canSee =
      transaction && (hasPermission(actor, PERMISSIONS.TRANSACTIONS_READ) || touchesOwner(transaction, actor.id));

    if (!canSee) {
      throw new AppError('Transacción no encontrada', 404);
    }
    return transaction;
  }

  private async execute(actor: AuthUser, idempotencyKey: string | undefined, draft: PostingDraft): Promise<PostingResult> {
    const command: PostingCommand = {
      ...draft,
      amount: normalizeAmount(draft.amount),
      initiatedById: actor.id,
      idempotencyKey: idempotencyKey ?? null,
    };

    if (!idempotencyKey) {
      return { transaction: await this.ledgerRepository.post(command), replayed: false };
    }

    const fingerprint = postingFingerprint(command);
    const existing = await this.idempotencyStore.acquire(actor.id, idempotencyKey, fingerprint);
    if (existing) {
      return this.resolveStored(existing, fingerprint, command);
    }

    let completed = false;
    try {
      const previous = await this.ledgerRepository.findByIdempotencyKey(actor.id, idempotencyKey);
      const result = previous
        ? this.replay(previous, command)
        : { transaction: await this.ledgerRepository.post(command), replayed: false };

      await this.idempotencyStore.complete(actor.id, idempotencyKey, fingerprint, result.transaction.id);
      completed = true;
      return result;
    } catch (err) {
      if (err instanceof DuplicateIdempotencyKeyError) {
        const winner = await this.ledgerRepository.findByIdempotencyKey(actor.id, idempotencyKey);
        if (winner) {
          const result = this.replay(winner, command);
          await this.idempotencyStore.complete(actor.id, idempotencyKey, fingerprint, winner.id);
          completed = true;
          return result;
        }
      }
      throw err;
    } finally {
      if (!completed) {
        await this.idempotencyStore.release(actor.id, idempotencyKey);
      }
    }
  }

  private async resolveStored(
    stored: IdempotencyRecord,
    fingerprint: string,
    command: PostingCommand,
  ): Promise<PostingResult> {
    if (stored.fingerprint !== fingerprint) {
      throw new AppError('La Idempotency-Key ya se usó para una operación distinta', 422);
    }
    if (stored.status === 'processing') {
      throw new AppError('Ya hay una operación en curso con esta Idempotency-Key. Reintenta en unos segundos.', 409);
    }

    const transaction = await this.ledgerRepository.findById(stored.transactionId);
    if (!transaction) {
      throw new Error(`La transacción ${stored.transactionId} registrada para la Idempotency-Key no existe`);
    }
    return this.replay(transaction, command);
  }

  private replay(previous: TransactionRecord, command: PostingCommand): PostingResult {
    const sameRequest =
      previous.type === command.type &&
      previous.amount === command.amount &&
      debitEntry(previous)?.accountId === command.debitAccountId &&
      creditEntry(previous)?.accountId === command.creditAccountId;

    if (!sameRequest) {
      throw new AppError('La Idempotency-Key ya se usó para una operación distinta', 422);
    }
    return { transaction: previous, replayed: true };
  }

  private async getCustomerAccount(number: string, label?: 'origen' | 'destino'): Promise<AccountRecord> {
    const suffix = label ? ` de ${label}` : '';

    if (!isValidAccountNumber(number)) {
      throw new AppError(`Número de cuenta${suffix} inválido (dígito verificador incorrecto)`, 422);
    }
    const account = await this.accountRepository.findByNumber(number);
    if (!account || account.type === 'INTERNAL') {
      throw new AppError(`Cuenta${suffix} no encontrada`, 404);
    }
    return account;
  }

  private async getVault(currency: string): Promise<AccountRecord> {
    const vault = await this.accountRepository.findInternalByCurrency(currency);
    if (!vault) {
      throw new Error(`No existe bóveda interna para ${currency}. Ejecuta el seeder (pnpm db:seed).`);
    }
    return vault;
  }
}
