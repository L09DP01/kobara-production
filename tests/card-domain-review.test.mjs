import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('admin review atomically binds domains and rejects stale revisions',async()=>{
  const db=new PGlite();
  const id='10000000-0000-4000-8000-000000000001';
  try{
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create table kobara_card_accounts(merchant_id uuid,environment text,revision integer,profile jsonb);
      create table kobara_checkout_origins(merchant_id uuid,environment text,origin text);
      insert into kobara_card_accounts values('${id}','test',0,'{"status":"pending"}');`);
    await db.exec(await readFile(new URL('../supabase/migrations/20261218181000_card_domain_review.sql',import.meta.url),'utf8'));
    const query='select review_kobara_card_domains($1,$2,$3,$4,$5)';
    await db.query(query,[id,'test',0,{status:'approved'},['https://shop.example']]);
    assert.equal((await db.query('select origin from kobara_checkout_origins')).rows[0].origin,'https://shop.example');
    await assert.rejects(db.query(query,[id,'test',0,{status:'suspended'},[]]));
    assert.equal((await db.query('select count(*)::int n from kobara_checkout_origins')).rows[0].n,1);
    await assert.rejects(db.query(query,[id,'test',1,{status:'approved'},['https://*.example']]));
    assert.equal((await db.query('select revision from kobara_card_accounts')).rows[0].revision,1);
  }finally{await db.close();}
});
