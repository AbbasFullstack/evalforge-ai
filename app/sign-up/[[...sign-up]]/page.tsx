import { SignUp } from '@clerk/nextjs';

export default function SignUpPage() {
  return (
    <main className="ef-auth-page flex min-h-screen items-center justify-center px-5 py-16">
      <SignUp
        forceRedirectUrl="/dashboard"
        appearance={{
          variables: {
            colorPrimary: '#795dff',
            colorBackground: '#0a1120',
            colorForeground: '#f7f9ff',
            colorMutedForeground: '#9ba8bd',
            colorInput: '#080e1a',
            colorInputForeground: '#f7f9ff',
            borderRadius: '1rem',
          },
        }}
      />
    </main>
  );
}
