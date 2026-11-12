import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

export const encryptPass = (password: string): Promise<string> => {
  return bcrypt.hash(password, SALT_ROUNDS);
};

export const comparePass = (password: string, encryptedPass: string): Promise<boolean> => {
  return bcrypt.compare(password, encryptedPass);
};
