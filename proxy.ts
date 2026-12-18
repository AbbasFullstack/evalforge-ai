import { clerkMiddleware } from '@clerk/nextjs/server';

export default clerkMiddleware(
  async (auth, request) => {
    if (request.nextUrl.pathname === '/dashboard' || request.nextUrl.pathname.startsWith('/dashboard/')) {
      await auth.protect();
    }
  },
  { signInUrl: '/sign-in' },
);

export const config = {
  matcher: ['/', '/dashboard(.*)', '/api/test-cases(.*)', '/api/evaluate(.*)', '/api/model-catalog(.*)', '/api/agent(.*)'],
};
