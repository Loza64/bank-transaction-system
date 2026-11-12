import { type Database } from '../../../../database/prisma.client';
import {
  type NewSessionData,
  type SessionPrincipal,
  type SessionRecord,
  type SessionRepository,
} from '../../domain/session.repository';

const sessionSelect = { id: true, userId: true, expiresAt: true, revokedAt: true } as const;

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: Database) {}

  create(data: NewSessionData): Promise<SessionRecord> {
    return this.prisma.session.create({ data, select: sessionSelect });
  }

  findByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    return this.prisma.session.findUnique({ where: { tokenHash }, select: sessionSelect });
  }

  async findPrincipal(sessionId: string): Promise<SessionPrincipal | null> {
    const row = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: {
        ...sessionSelect,
        user: {
          select: {
            id: true,
            username: true,
            blocked: true,
            deletedAt: true,
            role: {
              select: {
                id: true,
                name: true,
                active: true,
                deletedAt: true,
                permissions: { select: { permission: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });

    if (!row) {
      return null;
    }

    const { user, ...session } = row;
    return {
      session,
      user: {
        ...user,
        role: user.role
          ? { ...user.role, permissions: user.role.permissions.map(({ permission }) => permission) }
          : null,
      },
    };
  }

  rotate(currentId: string, next: NewSessionData): Promise<SessionRecord | null> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.session.updateMany({
        where: { id: currentId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count === 0) {
        return null;
      }
      return tx.session.create({ data: next, select: sessionSelect });
    });
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: number, exceptSessionId?: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null, ...(exceptSessionId ? { NOT: { id: exceptSessionId } } : {}) },
      data: { revokedAt: new Date() },
    });
  }
}
