import { Request, Response, NextFunction } from 'express';
import { Error as MongooseError } from 'mongoose';
import { ApiError } from '../utils/api-error';
import { env } from '../config/env';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  let status = 500;
  let message = 'Something went wrong';
  let details: unknown;

  if (error instanceof ApiError) {
    status = error.status;
    message = error.message;
    details = error.details;
  } else if (error instanceof MongooseError.ValidationError) {
    status = 400;
    message = 'Validation failed';
    details = Object.values(error.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (error instanceof MongooseError.CastError) {
    status = 400;
    message = `Invalid value for ${error.path}`;
  } else if (typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000) {
    status = 409;
    message = 'A record with that value already exists';
  }

  if (status === 500) {
    console.error(error);
  }

  res.status(status).json({
    success: false,
    message,
    ...(details ? { errors: details } : {}),
    ...(env.nodeEnv === 'development' && status === 500 && error instanceof Error
      ? { stack: error.stack }
      : {}),
  });
}
