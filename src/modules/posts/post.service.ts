import { PipelineStage, Types, isValidObjectId } from 'mongoose';
import { Post } from '../../models/post.model';
import { User } from '../../models/user.model';
import { ApiError } from '../../utils/api-error';
import { buildMeta, Pagination } from '../../utils/pagination';
import { CreatePostInput } from './post.validation';

export async function createPost(authorId: string, input: CreatePostInput) {
  const post = await Post.create({
    title: input.title,
    body: input.body,
    author: new Types.ObjectId(authorId),
  });
  return post.toObject();
}

export async function getPostsByUser(userId: string, pagination: Pagination) {
  if (!isValidObjectId(userId)) {
    throw ApiError.badRequest('Invalid user id');
  }

  const pipeline: PipelineStage[] = [
    { $match: { _id: new Types.ObjectId(userId) } },
    {
      $lookup: {
        from: 'posts',
        localField: '_id',
        foreignField: 'author',
        as: 'joined',
        pipeline: [
          {
            $facet: {
              items: [
                { $sort: { createdAt: -1 } },
                { $skip: pagination.skip },
                { $limit: pagination.limit },
                { $project: { title: 1, body: 1, createdAt: 1 } },
              ],
              stats: [{ $count: 'total' }],
            },
          },
        ],
      },
    },
    { $unwind: '$joined' },
    {
      $project: {
        _id: 0,
        author: { id: '$_id', name: '$name', email: '$email' },
        posts: '$joined.items',
        total: { $ifNull: [{ $arrayElemAt: ['$joined.stats.total', 0] }, 0] },
      },
    },
  ];

  const [result] = await User.aggregate(pipeline);
  if (!result) {
    throw ApiError.notFound('User not found');
  }

  return {
    author: result.author,
    items: result.posts,
    meta: buildMeta(result.total, pagination),
  };
}
