import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('checkout migration is non-destructive and denies browser roles access', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create table merchants(id uuid primary key); create table payments(id uuid primary key);`);
    await db.exec(await readFile(new URL('../supabase/migrations/20261218180000_checkout_sessions.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/20261218182000_payment_widgets.sql',import.meta.url),'utf8'));
    const {rows} = await db.query(`select relrowsecurity from pg_class where relname='kobara_checkout_sessions'`);
    assert.equal(rows[0].relrowsecurity,true);
    for (const role of ['anon','authenticated']) {
      const privileges = await db.query(`select has_table_privilege($1,'kobara_checkout_sessions','SELECT') as read,
        has_table_privilege($1,'kobara_checkout_sessions','INSERT') as write`,[role]);
      assert.equal(privileges.rows[0].read,false);
      assert.equal(privileges.rows[0].write,false);
    }
    const privileges = await db.query(`select has_table_privilege('service_role','kobara_checkout_sessions','SELECT') as read,
      has_table_privilege('service_role','payments','UPDATE') as financial_write`);
    assert.equal(privileges.rows[0].read,true);
    assert.equal(privileges.rows[0].financial_write,false);
    const widgetPrivileges=await db.query(`select has_table_privilege('anon','kobara_payment_widgets','SELECT') as read,
      has_table_privilege('authenticated','kobara_payment_widgets','INSERT') as write`);
    assert.equal(widgetPrivileges.rows[0].read,false);
    assert.equal(widgetPrivileges.rows[0].write,false);
  } finally { await db.close(); }
});
