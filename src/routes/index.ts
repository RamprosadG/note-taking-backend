import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes';
import userRoutes from '../modules/users/user.routes';
import noteRoutes from '../modules/notes/note.routes';
import postRoutes from '../modules/posts/post.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/notes', noteRoutes);
router.use('/posts', postRoutes);

export default router;
