import type { Metadata } from 'next';
import './globals.css';
import { ClerkProvider } from '@clerk/nextjs';

export const metadata: Metadata = {
  title: 'EvalForge AI — Test. Score. Compare AI Models.',
  description: 'Create repeatable test cases and compare AI model answers with EvalForge AI.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider signInForceRedirectUrl="/dashboard" signUpForceRedirectUrl="/dashboard">
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
