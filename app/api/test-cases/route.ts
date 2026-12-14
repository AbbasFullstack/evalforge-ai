import { NextResponse } from "next/server";
import { sql, ensureTable } from "../../../lib/db";

export async function GET() {
  try {
    await ensureTable();
    const rows = await sql`
      SELECT id, question, expected_answer, category, created_at
      FROM test_cases ORDER BY id DESC
    `;
    return NextResponse.json({ testCases: rows });
  } catch {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const question = String(body.question || "").trim();
    const expectedAnswer = String(body.expectedAnswer || "").trim();
    const category = String(body.category || "General").trim();
    if (!question || !expectedAnswer) {
      return NextResponse.json(
        { error: "Question and expected answer are required" },
        { status: 400 }
      );
    }
    await ensureTable();
    const rows = await sql`
      INSERT INTO test_cases (question, expected_answer, category)
      VALUES (${question}, ${expectedAnswer}, ${category})
      RETURNING id, question, expected_answer, category, created_at
    `;
    return NextResponse.json({ testCase: rows[0] });
  } catch {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "ID required" }, { status: 400 });
    }
    await ensureTable();
    await sql`DELETE FROM test_cases WHERE id = ${id}`;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
