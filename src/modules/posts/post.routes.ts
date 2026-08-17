import { Router } from 'express';
import * as controller from './post.controller';
import { createPostSchema } from './post.validation';
import { validate } from '../../middlewares/validate';
import { authenticate } from '../../middlewares/authenticate';
import { asyncHandler } from '../../utils/async-handler';

const router = Router();

router.get('/user/:userId', asyncHandler(controller.listByUser));

router.post('/', authenticate, validate(createPostSchema), asyncHandler(controller.create));

export default router;
