export interface UserRecord {
  id: number;
  username: string;
  name: string;
  surname: string;
  email: string;
  blocked: boolean;
  role: { id: number; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface UserWithPassword extends UserRecord {
  password: string;
}

export interface CreateUserData {
  username: string;
  name: string;
  surname: string;
  email: string;
  passwordHash: string;
  roleId: number | null;
}

export interface UpdateUserData {
  username?: string;
  name?: string;
  surname?: string;
  email?: string;
  passwordHash?: string;
  roleId?: number | null;
  blocked?: boolean;
}

export const toUserResponse = (user: UserRecord) => ({
  id: user.id,
  username: user.username,
  name: user.name,
  surname: user.surname,
  email: user.email,
  blocked: user.blocked,
  role: user.role,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
  deletedAt: user.deletedAt,
});
