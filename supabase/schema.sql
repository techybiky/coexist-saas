-- Run this in the Supabase SQL editor for your project

create table if not exists profiles (
  id uuid references auth.users(id) primary key,
  tier text not null default 'free' check (tier in ('free', 'pro')),
  stripe_customer_id text,
  stripe_subscription_id text,
  created_at timestamptz default now()
);

create table if not exists usage (
  user_id uuid references auth.users(id),
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);

-- Auto-create a free profile whenever a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, tier) values (new.id, 'free');
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Row level security
alter table profiles enable row level security;
alter table usage enable row level security;

-- Read-only for the owning user. Deliberately no INSERT/UPDATE/DELETE policies for the
-- `authenticated` role on either table — RLS defaults to deny, so with no write policy present,
-- a signed-in user cannot write to their own or anyone else's `profiles`/`usage` row via the
-- client (anon/authenticated) API keys. All writes (tier changes, usage counters) happen
-- exclusively through the server, using the service_role key in lib/supabase/server.ts, which
-- bypasses RLS by design. Do not add client-writable INSERT/UPDATE policies to these tables —
-- that would let a user set their own tier to "pro" for free.
create policy "Users can read own profile" on profiles for select using (auth.uid() = id);
create policy "Users can read own usage" on usage for select using (auth.uid() = user_id);

-- After running this in the Supabase SQL editor, verify in the dashboard (Authentication >
-- Policies) that both tables show RLS enabled with exactly these two SELECT policies and
-- nothing else — a stray permissive policy added later would silently reopen this.
