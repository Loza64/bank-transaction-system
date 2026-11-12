import { buildDatabaseUrl } from './database-url';

describe('buildDatabaseUrl', () => {
  const parts = { POSTGRES_USER: 'postgres', POSTGRES_PASSWORD: 'p@ss:w*rd/1', POSTGRES_DB: 'bank' };

  it('builds the URL from POSTGRES_* and escapes special characters in the password', () => {
    const url = new URL(buildDatabaseUrl({ ...parts, POSTGRES_HOST: 'some-postgres', POSTGRES_PORT: '5432' }));

    expect(url.hostname).toBe('some-postgres');
    expect(url.port).toBe('5432');
    expect(decodeURIComponent(url.password)).toBe('p@ss:w*rd/1');
    expect(url.pathname).toBe('/bank');
  });

  it('defaults to localhost:5432', () => {
    expect(buildDatabaseUrl(parts)).toContain('@localhost:5432/bank');
  });

  it('prefers an explicit DATABASE_URL', () => {
    expect(buildDatabaseUrl({ ...parts, DATABASE_URL: 'postgresql://x' })).toBe('postgresql://x');
  });

  it('returns an empty string when credentials are missing', () => {
    expect(buildDatabaseUrl({})).toBe('');
  });
});
