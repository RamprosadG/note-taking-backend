import { Request, Response } from 'express';
import * as postService from './post.service';
import { getPagination } from '../../utils/pagination';

export async function create(req: Request, res: Response) {
  const post = await postService.createPost(req.user!.id, req.body);
  res.status(201).json({ success: true, data: post });
}

export async function listByUser(req: Request, res: Response) {
  const result = await postService.getPostsByUser(req.params.userId, getPagination(req.query));
  res.json({
    success: true,
    data: result.items,
    author: result.author,
    meta: result.meta,
  });
}
