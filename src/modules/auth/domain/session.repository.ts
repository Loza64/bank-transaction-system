export interface SessionRecord {
  id: string;
  userId: number;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface NewSessionData {
  userId: number;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ipAddress?: string;
}

export interface SessionPrincipal {
  session: SessionRecord;
  user: {
    id: number;
    username: string;
    blocked: boolean;
    deletedAt: Date | null;
    role: {
      id: number;
      name: string;
      active: boolean;
      deletedAt: Date | null;
      permissions: { name: string }[];
    } | null;
  };
}

export interface SessionRepository {
  create(data: NewSessionData): Promise<SessionRecord>;
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  findPrincipal(sessionId: string): Promise<SessionPrincipal | null>;
  rotate(currentId: string, next: NewSessionData): Promise<SessionRecord | null>;
  revoke(sessionId: string): Promise<void>;
  revokeAllForUser(userId: number, exceptSessionId?: string): Promise<void>;
}
