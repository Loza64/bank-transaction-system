import { type Request, type Response, type NextFunction } from 'express';
import { Prisma } from '../../generated/prisma/client';
import { AppError } from '../errors/AppError';
import { errorLog } from '../logger/logger';
import { env } from '../config/env';

const mapPrismaError = (err: Prisma.PrismaClientKnownRequestError): AppError | null => {
  switch (err.code) {
    case 'P2002':
      return new AppError('El recurso ya existe (valor duplicado)', 409);
    case 'P2003':
      return new AppError('La operación viola una relación con otro recurso', 409);
    case 'P2025':
      return new AppError('Recurso no encontrado', 404);
    default:
      return null;
  }
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const error =
    err instanceof Prisma.PrismaClientKnownRequestError ? (mapPrismaError(err) ?? err) : err;

  if (error instanceof AppError) {
    errorLog('Operational error: %s', error.message);
    res.status(error.statusCode).json({
      status: error.statusCode,
      message: error.message,
    });
    return;
  }

  errorLog('Unexpected error: %O', error);

  res.status(500).json({
    status: 500,
    message: env.isDev && error instanceof Error ? error.message : 'Internal server error',
  });
};
