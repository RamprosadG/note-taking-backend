import mongoose from 'mongoose';
import { env } from './env';
import { User } from '../models/user.model';
import { Note } from '../models/note.model';
import { Post } from '../models/post.model';

export async function connectDatabase(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.mongoUri, { autoIndex: false });

  await Promise.all([User.syncIndexes(), Note.syncIndexes(), Post.syncIndexes()]);

  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
