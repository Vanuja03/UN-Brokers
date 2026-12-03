import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError.js';

const incentiveEditors = ['un@unibro.lk', 'vinnathvanuja@gmail.com'];

export function canManageIncentives(email?: string) {
  return incentiveEditors.includes((email || '').trim().toLowerCase());
}

export function requireIncentiveAccess(req: Request, _res: Response, next: NextFunction) {
  if (!canManageIncentives(req.admin?.email)) {
    return next(new AppError(403, 'You do not have permission to do that.'));
  }
  next();
}
