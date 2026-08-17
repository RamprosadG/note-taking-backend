import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.email('A valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  interests: z.array(z.string().trim().toLowerCase().min(1)).max(20).optional(),
});

export const loginSchema = z.object({
  email: z.email('A valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
