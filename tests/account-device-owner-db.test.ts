import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("account device RPCs require the current active session and retain old account-only access", async () => {
  const db = new PGlite();
  const a = "00000000-0000-4000-8000-000000000001";
  const b = "00000000-0000-4000-8000-000000000002";
  const current = "00000000-0000-4000-8000-000000000010";
  const other = "00000000-0000-4000-8000-000000000011";
  const foreign = "00000000-0000-4000-8000-000000000012";
  const expired = "00000000-0000-4000-8000-000000000013";
  const old = "00000000-0000-4000-8000-000000000014";
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; grant usage on schema auth to anon,authenticated,service_role;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('app.uid',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('app.jwt',true),'')::jsonb,'{}'::jsonb) $$;
      create table auth.sessions(id uuid primary key,user_id uuid,user_agent text,created_at timestamptz default now(),updated_at timestamptz,not_after timestamptz);
      create function public.alo_member() returns uuid language plpgsql stable security definer as $$
      begin
        if auth.uid() is null or auth.jwt()->>'is_anonymous' = 'true' then
          raise exception 'registered_account_required' using errcode='42501';
        end if; return auth.uid();
      end $$;
      revoke all on function public.alo_member() from public,anon,authenticated;
      insert into auth.sessions(id,user_id,user_agent,not_after) values
        ('${current}','${a}','Current',null),('${other}','${a}','Other',null),
        ('${foreign}','${b}','Foreign',null),('${expired}','${a}','Expired',now()-interval '1 second'),
        ('${old}','${a}','Old',null);
    `);
    const draft = await readFile(
      new URL("../docs/security/alo-2027/draft.sql", import.meta.url),
      "utf8",
    );
    const start = draft.indexOf("CREATE FUNCTION public.my_sessions()");
    // Keep the historical functions exactly as they are written in the draft.
    const stop = draft.indexOf("-- Blockieren", start);
    assert.ok(start >= 0 && stop > start);
    await db.exec(draft.slice(start, stop));
    await db.exec(
      "revoke all on function public.my_sessions(), public.end_session(uuid) from public,anon; grant execute on function public.my_sessions(), public.end_session(uuid) to authenticated, service_role;",
    );
    await db.exec(
      await readFile(
        new URL(
          "../supabase/migrations/20261231050600_account_devices_expected_owner.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    const login = (owner: string, session: string | null, guest = false) =>
      db.exec(
        `reset role; set role authenticated; select set_config('app.uid','${owner}',false); select set_config('app.jwt','${JSON.stringify({ session_id: session, is_anonymous: guest })}',false);`,
      );
    const call = (sql: string, args: unknown[]) => db.query(sql, args);
    await login(a, current);
    const rows = await call("select id,current from public.account_devices_read_for_owner($1)", [
      a,
    ]);
    assert.deepEqual(rows.rows.map((row) => row.id).sort(), [current, other, old].sort());
    assert.equal(rows.rows.find((row) => row.id === current)?.current, true);
    await assert.rejects(call("select * from public.account_devices_read_for_owner($1)", [b]));
    await assert.rejects(call("select public.account_device_end_for_owner($1,$2)", [b, other]));
    assert.equal(
      (await call("select public.account_device_end_for_owner($1,$2) as ended", [a, foreign]))
        .rows[0].ended,
      false,
    );
    assert.equal(
      (await call("select public.account_device_end_for_owner($1,$2) as ended", [a, current]))
        .rows[0].ended,
      false,
    );
    await login(a, expired);
    await assert.rejects(call("select public.account_device_end_for_owner($1,$2)", [a, other]));
    await login(a, foreign);
    await assert.rejects(call("select * from public.account_devices_read_for_owner($1)", [a]));
    await login(a, current, true);
    await assert.rejects(call("select * from public.account_devices_read_for_owner($1)", [a]));
    await login(a, current);
    assert.equal(
      (await call("select public.account_device_end_for_owner($1,$2) as ended", [a, other])).rows[0]
        .ended,
      true,
    );
    assert.equal((await call("select public.end_session($1) as ended", [old])).rows[0].ended, true);
    await db.exec("reset role");
    assert.deepEqual(
      (await db.query("select id from auth.sessions order by id")).rows.map((row) => row.id),
      [current, foreign, expired].sort(),
    );
    await db.exec("set role anon");
    await assert.rejects(call("select * from public.account_devices_read_for_owner($1)", [a]));
    await db.exec(
      "reset role; set role service_role; select set_config('app.uid','',false); select set_config('app.jwt','{}',false);",
    );
    assert.deepEqual((await db.query("select * from public.my_sessions()")).rows, []);
    await assert.rejects(call("select * from public.account_devices_read_for_owner($1)", [a]));
  } finally {
    await db.close();
  }
});
