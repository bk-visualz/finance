-- Finance app schema. Single user today, but every row is owned by a user and
-- protected by row-level security so the data is never readable without login.

create type bucket as enum ('income', 'expense', 'saving', 'debt', 'transfer');
create type account_kind as enum ('cash', 'saving', 'debt', 'investment', 'asset');
create type txn_status as enum ('posted', 'pending', 'excluded');

create table profiles (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  display_name text not null default '',
  currency text not null default '$',
  date_format text not null default 'dd/MM/yyyy',
  start_year int not null default extract(year from now())::int,
  start_month int not null default 1,
  week_starts_on int not null default 0,
  created_at timestamptz not null default now()
);

create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null,
  kind account_kind not null,
  source text not null default 'manual',
  opening_balance numeric(14,2) not null default 0,
  sort_order int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- Groups are categories with parent_id null. Savings / debt / transfer
-- categories point at the account they move money into.
create table categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null,
  bucket bucket not null,
  parent_id uuid references categories on delete cascade,
  expense_type text check (expense_type in ('fixed', 'variable')),
  income_type text check (income_type in ('active', 'passive', 'windfall')),
  account_id uuid references accounts on delete set null,
  enabled boolean not null default true,
  sort_order int not null default 0
);

-- Investment accounts are tracked by value snapshots, not by summing transactions.
create table account_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  account_id uuid not null references accounts on delete cascade,
  date date not null,
  value numeric(14,2) not null
);

create table bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null default '',
  amount numeric(14,2) not null default 0,
  amount_paid numeric(14,2) not null default 0,
  due_date date,
  repeat_rule text check (repeat_rule in ('none', 'weekly', 'monthly', 'yearly')) default 'none'
);

create table goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null default '',
  target numeric(14,2) not null default 0,
  saved numeric(14,2) not null default 0,
  start_date date,
  due_date date
);

create table transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  date date not null,
  description text not null default '',
  amount numeric(14,2) not null default 0,
  account_id uuid references accounts on delete set null,
  bucket bucket,
  category_id uuid references categories on delete set null,
  tags text[] not null default '{}',
  status txn_status not null default 'posted',
  is_subscription boolean not null default false,
  bill_id uuid references bills on delete set null,
  goal_id uuid references goals on delete set null,
  source text not null default 'manual',
  created_at timestamptz not null default now()
);
create index transactions_user_date on transactions (user_id, date desc);

create table budgets (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  month date not null,               -- first day of the month
  category_id uuid not null references categories on delete cascade,
  amount numeric(14,2) not null default 0,
  primary key (user_id, month, category_id)
);

create table rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null default '',
  match_field text not null default 'description' check (match_field in ('description', 'amount', 'account')),
  match_op text not null default 'contains' check (match_op in ('contains', 'equals', 'starts_with', 'gt', 'lt')),
  match_value text not null default '',
  set_bucket bucket,
  set_category_id uuid references categories on delete set null,
  set_subscription boolean,
  set_status txn_status,
  enabled boolean not null default true,
  sort_order int not null default 0
);

-- Row-level security: each user only ever sees their own rows.
do $$
declare t text;
begin
  foreach t in array array['profiles','accounts','categories','account_snapshots','bills','goals','transactions','budgets','rules']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows" on %I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

create index on accounts (user_id);
create index on categories (user_id);
create index on categories (parent_id);
create index on categories (account_id);
create index on account_snapshots (account_id, date);
create index on transactions (account_id);
create index on transactions (category_id);
create index on transactions (bill_id);
create index on transactions (goal_id);
create index on budgets (category_id);
create index on rules (user_id);
create index on rules (set_category_id);
create index on bills (user_id);
create index on goals (user_id);
create index on account_snapshots (user_id);

-- Newer Supabase projects don't expose SQL-created tables to the API roles by default.
-- Signed-in users get table access (row-level security above still limits them to their own rows); anon gets none.
grant usage on schema public to authenticated;
grant select, insert, update, delete on profiles, accounts, categories, account_snapshots, bills, goals, transactions, budgets, rules to authenticated;
revoke all on profiles, accounts, categories, account_snapshots, bills, goals, transactions, budgets, rules from anon;
