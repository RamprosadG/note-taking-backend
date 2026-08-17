import { Request, Response, NextFunction, RequestHandler } from 'express';

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

export function asyncHandler(handler: Handler): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}
