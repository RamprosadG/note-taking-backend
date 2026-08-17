import { z } from 'zod';
import { ROLES } from '../../models/user.model';

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.email('A valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  role: z.enum(ROLES).optional(),
  interests: z.array(z.string().trim().toLowerCase().min(1)).max(20).optional(),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    email: z.email().optional(),
    password: z.string().min(8).max(72).optional(),
    role: z.enum(ROLES).optional(),
    interests: z.array(z.string().trim().toLowerCase().min(1)).max(20).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
