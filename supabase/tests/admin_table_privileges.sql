begin;
select no_plan();

-- Assert effective privileges, not migration text. Run on fresh strict-grants
-- and legacy-auto-grants stacks; existing suites exercise row-level behavior.
select ok(
  has_table_privilege('anon', 'public.' || table_name, 'SELECT'),
  'anonymous SELECT granted explicitly: ' || table_name
) from (values ('divisions'), ('members'), ('research'), ('documentation'), ('assets')) tables(table_name);

select ok(
  has_table_privilege('authenticated', 'public.' || table_name, privilege),
  'authenticated ' || privilege || ' allowed through RLS: ' || table_name
)
from (values ('divisions'), ('members'), ('research'), ('documentation'), ('assets')) tables(table_name)
cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE')) privileges(privilege);

select ok(
  not has_table_privilege('anon', 'public.' || table_name, privilege),
  'anonymous ' || privilege || ' denied: ' || table_name
)
from (values ('divisions'), ('members'), ('research'), ('documentation'), ('assets')) tables(table_name)
cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) privileges(privilege);

-- TRUNCATE does not use RLS. Legacy default ALL grants must not leave it behind.
select ok(
  not has_table_privilege('authenticated', 'public.' || table_name, privilege),
  'authenticated unnecessary ' || privilege || ' denied: ' || table_name
)
from (values ('divisions'), ('members'), ('research'), ('documentation'), ('assets')) tables(table_name)
cross join (values ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) privileges(privilege);

select ok(
  (select relrowsecurity from pg_class where oid = ('public.' || table_name)::regclass),
  'table grant never replaces RLS: ' || table_name
) from (values ('divisions'), ('members'), ('research'), ('documentation'), ('assets')) tables(table_name);

select ok(
  not has_table_privilege('anon', 'public.' || table_name, privilege),
  'anonymous internal table privilege denied: ' || table_name || ' ' || privilege
)
from (values ('admins'), ('asset_object_lifecycle'), ('password_attempt_windows')) tables(table_name)
cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) privileges(privilege);

select ok(
  has_table_privilege('authenticated', 'public.' || table_name, 'SELECT'),
  'authenticated internal SELECT remains RLS-protected: ' || table_name
) from (values ('admins'), ('asset_object_lifecycle')) tables(table_name);

select ok(
  not has_table_privilege('authenticated', 'public.' || table_name, privilege),
  'authenticated internal mutation denied: ' || table_name || ' ' || privilege
)
from (values ('admins'), ('asset_object_lifecycle')) tables(table_name)
cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) privileges(privilege);

select ok(
  not has_table_privilege('authenticated', 'public.password_attempt_windows', privilege),
  'authenticated cannot access Auth counters: ' || privilege
) from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'), ('MAINTAIN')) privileges(privilege);

select ok(has_schema_privilege('anon', 'public', 'USAGE'), 'anonymous public schema usage');
select ok(has_schema_privilege('authenticated', 'public', 'USAGE'), 'authenticated public schema usage');

select * from finish();
rollback;
