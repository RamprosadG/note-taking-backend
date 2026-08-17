import { QueryFilter, Types, isValidObjectId } from 'mongoose';
import { INote, Note } from '../../models/note.model';
import { Role } from '../../models/user.model';
import { ApiError } from '../../utils/api-error';
import { buildMeta, Pagination } from '../../utils/pagination';
import { CreateNoteInput, UpdateNoteInput } from './note.validation';

interface Actor {
  id: string;
  role: Role;
}

interface ListOptions {
  pagination: Pagination;
  ownerFilter?: string;
}

export async function listNotes(actor: Actor, { pagination, ownerFilter }: ListOptions) {
  const filter: QueryFilter<INote> = {};

  if (actor.role === 'admin') {
    if (ownerFilter) {
      if (!isValidObjectId(ownerFilter)) {
        throw ApiError.badRequest('owner must be a valid id');
      }
      filter.owner = new Types.ObjectId(ownerFilter);
    }
  } else {
    filter.owner = new Types.ObjectId(actor.id);
  }

  const [items, total] = await Promise.all([
    Note.find(filter)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .populate('owner', 'name email')
      .lean(),
    Note.countDocuments(filter),
  ]);

  return { items, meta: buildMeta(total, pagination) };
}

export async function getNoteById(actor: Actor, noteId: string) {
  if (!isValidObjectId(noteId)) {
    throw ApiError.badRequest('Invalid note id');
  }

  const note = await Note.findById(noteId).populate('owner', 'name email').lean();
  if (!note) {
    throw ApiError.notFound('Note not found');
  }

  const ownerId = (note.owner as unknown as { _id: Types.ObjectId })._id ?? note.owner;
  if (actor.role !== 'admin' && String(ownerId) !== actor.id) {
    throw ApiError.forbidden('This note belongs to another user');
  }

  return note;
}

export async function createNote(actor: Actor, input: CreateNoteInput) {
  const note = await Note.create({
    title: input.title,
    content: input.content,
    owner: new Types.ObjectId(actor.id),
  });
  return note.toObject();
}

export async function updateNote(actor: Actor, noteId: string, input: UpdateNoteInput) {
  if (!isValidObjectId(noteId)) {
    throw ApiError.badRequest('Invalid note id');
  }

  const filter: QueryFilter<INote> =
    actor.role === 'admin'
      ? { _id: noteId }
      : { _id: noteId, owner: new Types.ObjectId(actor.id) };

  const note = await Note.findOneAndUpdate(filter, input, {
    new: true,
    runValidators: true,
  }).lean();

  if (!note) {
    throw ApiError.notFound('Note not found or not yours');
  }
  return note;
}

export async function deleteNote(actor: Actor, noteId: string) {
  if (!isValidObjectId(noteId)) {
    throw ApiError.badRequest('Invalid note id');
  }

  const filter: QueryFilter<INote> =
    actor.role === 'admin'
      ? { _id: noteId }
      : { _id: noteId, owner: new Types.ObjectId(actor.id) };

  const note = await Note.findOneAndDelete(filter).lean();
  if (!note) {
    throw ApiError.notFound('Note not found or not yours');
  }
}
