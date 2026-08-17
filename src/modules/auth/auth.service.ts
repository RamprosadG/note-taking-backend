import { IUser, User } from '../../models/user.model';
import { ApiError } from '../../utils/api-error';
import { signToken } from '../../utils/jwt';
import { LoginInput, RegisterInput } from './auth.validation';

function toPublicUser(user: IUser) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    interests: user.interests,
    createdAt: user.createdAt,
  };
}

export async function register(input: RegisterInput) {
  const existing = await User.exists({ email: input.email.toLowerCase() });
  if (existing) {
    throw ApiError.conflict('That email is already registered');
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    interests: input.interests ?? [],
    role: 'user',
  });

  return {
    user: toPublicUser(user),
    token: signToken({ sub: String(user._id), role: user.role }),
  };
}

export async function login(input: LoginInput) {
  const user = await User.findOne({ email: input.email.toLowerCase() }).select('+password');
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const passwordMatches = await user.comparePassword(input.password);
  if (!passwordMatches) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  return {
    user: toPublicUser(user),
    token: signToken({ sub: String(user._id), role: user.role }),
  };
}

export async function getCurrentUser(userId: string) {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }
  return toPublicUser(user);
}
