// Todas las rutas de Better Auth: /api/auth/sign-up/email, /api/auth/sign-in/username, /api/auth/verify-email...
import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth';

export const { GET, POST } = toNextJsHandler(auth);
