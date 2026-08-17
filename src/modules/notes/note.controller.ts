import { Request, Response } from 'express';
import * as noteService from './note.service';
import { getPagination } from '../../utils/pagination';

export async function list(req: Request, res: Response) {
  const result = await noteService.listNotes(req.user!, {
    pagination: getPagination(req.query),
    ownerFilter: typeof req.query.owner === 'string' ? req.query.owner : undefined,
  });
  res.json({ success: true, data: result.items, meta: result.meta });
}

export async function getOne(req: Request, res: Response) {
  const note = await noteService.getNoteById(req.user!, req.params.id);
  res.json({ success: true, data: note });
}

export async function create(req: Request, res: Response) {
  const note = await noteService.createNote(req.user!, req.body);
  res.status(201).json({ success: true, data: note });
}

export async function update(req: Request, res: Response) {
  const note = await noteService.updateNote(req.user!, req.params.id, req.body);
  res.json({ success: true, data: note });
}

export async function remove(req: Request, res: Response) {
  await noteService.deleteNote(req.user!, req.params.id);
  res.json({ success: true, message: 'Note deleted' });
}
