import { Router } from 'express';
import * as controller from './user.controller';
import { createUserSchema, updateUserSchema } from './user.validation';
import { validate } from '../../middlewares/validate';
import { authenticate, authorize } from '../../middlewares/authenticate';
import { asyncHandler } from '../../utils/async-handler';

const router = Router();

router.use(authenticate);

router.get(
  '/grouped-by-interests',
  authorize('admin'),
  asyncHandler(controller.groupedByInterests)
);

router.get('/', authorize('admin'), asyncHandler(controller.list));
router.post('/', authorize('admin'), validate(createUserSchema), asyncHandler(controller.create));

router.get('/:id', asyncHandler(controller.getOne));

router.patch(
  '/:id',
  authorize('admin'),
  validate(updateUserSchema),
  asyncHandler(controller.update)
);
router.delete('/:id', authorize('admin'), asyncHandler(controller.remove));

export default router;
