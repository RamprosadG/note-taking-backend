import { PipelineStage, Types, isValidObjectId } from 'mongoose';
import { User } from '../../models/user.model';
import { Note } from '../../models/note.model';
import { ApiError } from '../../utils/api-error';
import { buildMeta, Pagination } from '../../utils/pagination';
import { CreateUserInput, UpdateUserInput } from './user.validation';

const PUBLIC_FIELDS = 'name email role interests createdAt updatedAt';

export async function listUsers(pagination: Pagination) {
  const [items, total] = await Promise.all([
    User.find()
      .select(PUBLIC_FIELDS)
      .sort({ createdAt: -1 })
      .skip(pagination.skip)
      .limit(pagination.limit)
      .lean(),
    User.countDocuments(),
  ]);

  return { items, meta: buildMeta(total, pagination) };
}

export async function getUserById(userId: string) {
  if (!isValidObjectId(userId)) {
    throw ApiError.badRequest('Invalid user id');
  }

  const user = await User.findById(userId).select(PUBLIC_FIELDS).lean();
  if (!user) {
    throw ApiError.notFound('User not found');
  }
  return user;
}

export async function createUser(input: CreateUserInput) {
  const existing = await User.exists({ email: input.email.toLowerCase() });
  if (existing) {
    throw ApiError.conflict('That email is already registered');
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    role: input.role ?? 'user',
    interests: input.interests ?? [],
  });

  const { password, ...rest } = user.toObject();
  return rest;
}

export async function updateUser(userId: string, input: UpdateUserInput) {
  if (!isValidObjectId(userId)) {
    throw ApiError.badRequest('Invalid user id');
  }

  const user = await User.findById(userId).select(`${PUBLIC_FIELDS} +password`);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  if (input.email && input.email.toLowerCase() !== user.email) {
    const taken = await User.exists({ email: input.email.toLowerCase() });
    if (taken) {
      throw ApiError.conflict('That email is already registered');
    }
    user.email = input.email;
  }

  if (input.name !== undefined) user.name = input.name;
  if (input.role !== undefined) user.role = input.role;
  if (input.interests !== undefined) user.interests = input.interests;
  if (input.password !== undefined) user.password = input.password;

  await user.save();

  const { password, ...rest } = user.toObject();
  return rest;
}

export async function deleteUser(actorId: string, userId: string) {
  if (!isValidObjectId(userId)) {
    throw ApiError.badRequest('Invalid user id');
  }
  if (actorId === userId) {
    throw ApiError.badRequest('You cannot delete your own account');
  }

  const user = await User.findByIdAndDelete(userId).lean();
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  await Note.deleteMany({ owner: new Types.ObjectId(userId) });
}

export async function groupUsersByInterest(pagination: Pagination, interest?: string) {
  const match = interest
    ? { interests: interest.toLowerCase() }
    : { interests: { $type: 'string' } };

  const pipeline: PipelineStage[] = [
    { $match: match },
    { $unwind: '$interests' },
    ...(interest ? [{ $match: { interests: interest.toLowerCase() } }] : []),
    {
      $group: {
        _id: '$interests',
        userCount: { $sum: 1 },
        users: {
          $push: { id: '$_id', name: '$name', email: '$email', role: '$role' },
        },
      },
    },
    { $sort: { userCount: -1, _id: 1 } },
    {
      $facet: {
        groups: [
          { $skip: pagination.skip },
          { $limit: pagination.limit },
          { $project: { _id: 0, interest: '$_id', userCount: 1, users: 1 } },
        ],
        stats: [{ $count: 'totalGroups' }],
      },
    },
    {
      $project: {
        groups: 1,
        totalGroups: {
          $ifNull: [{ $arrayElemAt: ['$stats.totalGroups', 0] }, 0],
        },
      },
    },
  ];

  const [result] = await User.aggregate(pipeline);
  const groups = result?.groups ?? [];
  const totalGroups = result?.totalGroups ?? 0;

  return { items: groups, meta: buildMeta(totalGroups, pagination) };
}
