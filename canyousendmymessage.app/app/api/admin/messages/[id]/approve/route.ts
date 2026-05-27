// app/api/admin/messages/[id]/approve/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { requireAdmin } from '@/lib/auth/require-admin';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin.ok) {
    return NextResponse.json({ error: admin.reason }, { status: 401 });
  }

  const { id } = await params;
  const db = createSupabaseAdminClient();
  const { error } = await db
    .from('messages')
    .update({ status: 'approved', published_at: new Date().toISOString() } as unknown as never)
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: 'database_error' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
