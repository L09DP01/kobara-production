import { connection } from 'next/server';
import { AdminShell } from './admin-shell';
import {pendingCount} from './usd-requests/queue';

export const dynamic = 'force-dynamic';

export default async function SystemCoreLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return <AdminShell usdPending={await pendingCount()}>{children}</AdminShell>;
}
