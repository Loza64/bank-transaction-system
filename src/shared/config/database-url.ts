type EnvVars = Record<string, string | undefined>;

export const buildDatabaseUrl = (vars: EnvVars = process.env): string => {
  if (vars.DATABASE_URL) {
    return vars.DATABASE_URL;
  }

  const { POSTGRES_USER: user, POSTGRES_PASSWORD: password, POSTGRES_DB: database } = vars;
  if (!user || !password || !database) {
    return '';
  }

  const host = vars.POSTGRES_HOST ?? 'localhost';
  const port = vars.POSTGRES_PORT ?? '5432';

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}?schema=public`;
};
