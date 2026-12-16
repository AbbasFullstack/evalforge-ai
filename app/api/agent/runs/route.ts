import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { ensureAgentRunsTable, sql } from '../../../../lib/db';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await ensureAgentRunsTable();
    const runs = await sql`
      SELECT id, test_case_id, winner, summary, created_at
      FROM agent_runs
      WHERE user_id = ${userId}
      ORDER BY created_at DESC, id DESC
      LIMIT 3
    `;
    return NextResponse.json({ runs });
  } catch {
    return NextResponse.json({ error: 'Could not load agent run history.' }, { status: 500 });
  }
}
