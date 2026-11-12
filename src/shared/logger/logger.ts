import debug from 'debug';

export const serverLog = debug('bank:[server]');
export const swaggerLog = debug('bank:[swagger]');
export const errorLog = debug('bank:[error]');
export const databaseLog = debug('bank:[database]');
export const redisLog = debug('bank:[redis]');
