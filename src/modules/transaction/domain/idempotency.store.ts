export type IdempotencyRecord =
  | { status: 'processing'; fingerprint: string }
  | { status: 'completed'; fingerprint: string; transactionId: number };

export interface IdempotencyStore {
  acquire(userId: number, key: string, fingerprint: string): Promise<IdempotencyRecord | null>;
  complete(userId: number, key: string, fingerprint: string, transactionId: number): Promise<void>;
  release(userId: number, key: string): Promise<void>;
}
