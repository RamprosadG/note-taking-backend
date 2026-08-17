import { Request, Response } from 'express';
import * as userService from './user.service';
import { getPagination } from '../../utils/pagination';
import { ApiError } from '../../utils/api-error';

export async function list(req: Request, res: Response) {
  const result = await userService.listUsers(getPagination(req.query));
  res.json({ success: true, data: result.items, meta: result.meta });
}

export async function groupedByInterests(req: Request, res: Response) {
  const interest = typeof req.query.interest === 'string' ? req.query.interest : undefined;
  const result = await userService.groupUsersByInterest(getPagination(req.query), interest);
  res.json({ success: true, data: result.items, meta: result.meta });
}

export async function getOne(req: Request, res: Response) {
  if (req.user!.role !== 'admin' && req.user!.id !== req.params.id) {
    throw ApiError.forbidden();
  }
  const user = await userService.getUserById(req.params.id);
  res.json({ success: true, data: user });
}

export async function create(req: Request, res: Response) {
  const user = await userService.createUser(req.body);
  res.status(201).json({ success: true, data: user });
}

export async function update(req: Request, res: Response) {
  const user = await userService.updateUser(req.params.id, req.body);
  res.json({ success: true, data: user });
}

export async function remove(req: Request, res: Response) {
  await userService.deleteUser(req.user!.id, req.params.id);
  res.json({ success: true, message: 'User deleted' });
}
