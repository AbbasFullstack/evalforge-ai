import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { getProviderCatalog } from '../../../lib/provider-catalog';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const providers = await getProviderCatalog();
    return NextResponse.json({ providers });
  } catch {
    return NextResponse.json({ error: 'Could not load provider model lists.' }, { status: 500 });
  }
}
