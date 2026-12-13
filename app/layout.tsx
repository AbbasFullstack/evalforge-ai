import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EvalForge AI — Test. Score. Compare AI Models.',
  description: 'Create repeatable test cases and compare AI model answers with EvalForge AI.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
