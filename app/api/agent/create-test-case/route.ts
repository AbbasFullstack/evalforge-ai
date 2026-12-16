import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { ensureTable, sql } from '../../../../lib/db';
import { generateApiCachingTestCase } from '../../../../lib/evaluation';

export async function POST() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const generated = await generateApiCachingTestCase();
  if (!generated.success) {
    return NextResponse.json({ error: generated.error }, { status: 502 });
  }

  try {
    await ensureTable();
    const rows = await sql`
      INSERT INTO test_cases (user_id, question, expected_answer, category)
      VALUES (${userId}, ${generated.question}, ${generated.expectedAnswer}, 'API Performance & Caching')
      RETURNING id, question, expected_answer, category, created_at
    `;
    return NextResponse.json({ testCase: rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'The generated test case could not be saved.' }, { status: 500 });
  }
}
