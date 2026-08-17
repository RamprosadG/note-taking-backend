import { connectDatabase, disconnectDatabase } from '../config/database';
import { User } from '../models/user.model';
import { Note } from '../models/note.model';
import { Post } from '../models/post.model';

const INTEREST_POOL = ['chess', 'reading', 'cooking', 'football', 'photography', 'travel'];

function pickInterests(index: number): string[] {
  const first = INTEREST_POOL[index % INTEREST_POOL.length];
  const second = INTEREST_POOL[(index + 2) % INTEREST_POOL.length];
  return index % 4 === 3 ? [first] : [first, second];
}

async function seed() {
  await connectDatabase();

  await Promise.all([User.deleteMany({}), Note.deleteMany({}), Post.deleteMany({})]);

  const admin = await User.create({
    name: 'Site Admin',
    email: 'admin@example.com',
    password: 'admin1234',
    role: 'admin',
    interests: ['chess', 'reading'],
  });

  const users = [];
  for (let i = 1; i <= 12; i += 1) {
    const user = await User.create({
      name: `User ${i}`,
      email: `user${i}@example.com`,
      password: 'user1234',
      role: 'user',
      interests: pickInterests(i),
    });
    users.push(user);
  }

  const now = Date.now();
  const minutesAgo = (minutes: number) => new Date(now - minutes * 60_000);

  const noteDocs = [];
  const postDocs = [];
  let offset = 0;
  for (const user of [admin, ...users]) {
    for (let n = 1; n <= 5; n += 1) {
      offset += 17;
      noteDocs.push({
        title: `${user.name} note ${n}`,
        content: `Written by ${user.name}. This is note number ${n}.`,
        owner: user._id,
        createdAt: minutesAgo(offset),
        updatedAt: minutesAgo(offset),
      });
    }
    for (let p = 1; p <= 3; p += 1) {
      offset += 23;
      postDocs.push({
        title: `${user.name} post ${p}`,
        body: `A public post from ${user.name}, number ${p}.`,
        author: user._id,
        createdAt: minutesAgo(offset),
        updatedAt: minutesAgo(offset),
      });
    }
  }

  await Note.insertMany(noteDocs, { timestamps: false });
  await Post.insertMany(postDocs, { timestamps: false });

  console.log(`Seeded ${users.length + 1} users, ${noteDocs.length} notes, ${postDocs.length} posts`);
  console.log('Admin login: admin@example.com / admin1234');
  console.log('User login:  user1@example.com / user1234');

  await disconnectDatabase();
}

seed().catch(async (error) => {
  console.error(error);
  await disconnectDatabase();
  process.exit(1);
});
