import { Types } from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { User } from '../models/user.model';
import { Note } from '../models/note.model';
import { Post } from '../models/post.model';

function collect(node: unknown, stages: string[], indexes: string[]) {
  if (Array.isArray(node)) {
    node.forEach((child) => collect(child, stages, indexes));
    return;
  }
  if (node === null || typeof node !== 'object') {
    return;
  }
  const record = node as Record<string, unknown>;

  if (typeof record.stage === 'string') stages.push(record.stage);

  if (typeof record.indexName === 'string') indexes.push(record.indexName);

  if (Array.isArray(record.indexesUsed)) {
    record.indexesUsed.forEach((name) => {
      if (typeof name === 'string') indexes.push(name);
    });
  }
  if (typeof record.collectionScans === 'number' && record.collectionScans > 0) {
    stages.push('COLLSCAN');
  }

  if (record.stage === 'IDHACK') {
    indexes.push('_id_');
  }

  Object.values(record).forEach((value) => collect(value, stages, indexes));
}

function report(label: string, explain: unknown) {
  const stages: string[] = [];
  const indexes: string[] = [];
  collect(explain, stages, indexes);

  const unique = (values: string[]) => [...new Set(values)];
  const usedIndexes = unique(indexes);
  const collscan = stages.includes('COLLSCAN');
  const blockingSort = stages.includes('SORT');

  console.log(`\n${label}`);
  console.log(`  index      : ${usedIndexes.length ? usedIndexes.join(', ') : 'NONE'}`);
  console.log(`  stages     : ${unique(stages).join(' -> ') || 'n/a'}`);
  console.log(`  collscan   : ${collscan ? 'YES' : 'no'}`);
  console.log(`  memory sort: ${blockingSort ? 'YES' : 'no'}`);
}

async function main() {
  await connectDatabase();

  const sampleUser = await User.findOne({ email: 'user1@example.com' }).lean();
  if (!sampleUser) {
    throw new Error('Run "npm run seed" first');
  }
  const userId = new Types.ObjectId(String(sampleUser._id));

  report(
    'login  ->  User.findOne({ email })',
    await User.findOne({ email: 'user1@example.com' }).select('+password').explain('executionStats')
  );

  report(
    'admin user list  ->  User.find().sort({ createdAt: -1 }).skip(10).limit(10)',
    await User.find().sort({ createdAt: -1 }).skip(10).limit(10).explain('executionStats')
  );

  report(
    'user profile  ->  User.findById(id)',
    await User.findById(userId).explain('executionStats')
  );

  report(
    'scenario 1  ->  users grouped by interests (unfiltered)',
    await User.aggregate([
      { $match: { interests: { $type: 'string' } } },
      { $unwind: '$interests' },
      { $group: { _id: '$interests', userCount: { $sum: 1 } } },
    ]).explain('executionStats')
  );

  report(
    'scenario 1  ->  users grouped by interests (?interest=chess)',
    await User.aggregate([
      { $match: { interests: 'chess' } },
      { $unwind: '$interests' },
      { $match: { interests: 'chess' } },
      { $group: { _id: '$interests', userCount: { $sum: 1 } } },
    ]).explain('executionStats')
  );

  report(
    'my notes  ->  Note.find({ owner }).sort({ createdAt: -1 }).limit(10)',
    await Note.find({ owner: userId }).sort({ createdAt: -1 }).limit(10).explain('executionStats')
  );

  report(
    'admin note list  ->  Note.find().sort({ createdAt: -1 }).limit(10)',
    await Note.find().sort({ createdAt: -1 }).limit(10).explain('executionStats')
  );

  const sampleNote = await Note.findOne({ owner: userId }).lean();
  report(
    'single note  ->  Note.findOne({ _id, owner })',
    await Note.findOne({ _id: sampleNote!._id, owner: userId }).explain('executionStats')
  );

  report(
    'scenario 2  ->  posts of one user through $lookup',
    await User.aggregate([
      { $match: { _id: userId } },
      {
        $lookup: {
          from: 'posts',
          localField: '_id',
          foreignField: 'author',
          as: 'joined',
          pipeline: [
            {
              $facet: {
                items: [{ $sort: { createdAt: -1 } }, { $limit: 10 }],
                stats: [{ $count: 'total' }],
              },
            },
          ],
        },
      },
    ]).explain('executionStats')
  );

  report(
    'scenario 2 inner side  ->  Post.find({ author }).sort({ createdAt: -1 })',
    await Post.find({ author: userId }).sort({ createdAt: -1 }).explain('executionStats')
  );

  await disconnectDatabase();
}

main().catch(async (error) => {
  console.error(error);
  await disconnectDatabase();
  process.exit(1);
});
