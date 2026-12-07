-- JUSA Airtime Yako: schema, RLS, RBAC, storage. Run in the SQL editor or `supabase db push`.

-- ---------- profiles (1:1 with auth.users) + RBAC ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text not null default '' check (phone = '' or phone ~ '^\+2637[1-9][0-9]{7}$'),
  role text not null default 'user' check (role in ('user','admin')),
  avatar_path text,
  notifications_enabled boolean not null default true,
  preferred_sim text not null default 'ask' check (preferred_sim in ('ask','sim1','sim2')),
  mask_pin boolean not null default true,
  created_at timestamptz not null default now()
);

create function public.is_admin() returns boolean
language sql security definer stable set search_path = public as
$$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- networks (shared config, admin-managed) ----------
create table public.networks (
  id bigint generated always as identity primary key,
  network_name text not null unique,
  pin_length int not null default 0 check (pin_length between 0 and 30),
  ussd_template text not null default ''
    check (ussd_template = '' or ussd_template ~ '^[0-9*#]*\{PIN\}[0-9*#]*$'),
  airtime_template text not null default ''
    check (airtime_template = '' or (
      airtime_template ~ '^[0-9*#+]*(\{PHONE\}|\{AMOUNT\})[0-9*#+]*(\{PHONE\}|\{AMOUNT\})[0-9*#+]*$'
      and airtime_template like '%{PHONE}%' and airtime_template like '%{AMOUNT}%')),
  is_active boolean not null default false
);

-- ---------- per-user data ----------
create table public.recipients (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient_name text not null check (length(recipient_name) between 1 and 60),
  phone text not null check (phone ~ '^\+2637[1-9][0-9]{7}$'),
  is_favorite boolean not null default false,
  unique (user_id, phone)
);

create table public.transactions (          -- voucher scans
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  network_id bigint not null references public.networks(id),
  pin_hash text not null,
  amount numeric(12,2) check (amount is null or amount >= 0),
  status text not null default 'processing' check (status in ('processing','successful','failed','unknown')),
  network_response text not null default '',
  transaction_date timestamptz not null default now()
);
create unique index transactions_pin_unique on public.transactions (pin_hash) where status <> 'failed';

create table public.airtime_orders (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  network_id bigint not null references public.networks(id),
  recipient_id bigint references public.recipients(id) on delete set null,
  recipient_name text not null,
  phone text not null,
  amount_cents int not null check (amount_cents > 0),
  status text not null default 'processing' check (status in ('processing','successful','failed','unknown')),
  network_response text not null default '',
  transaction_date timestamptz not null default now()
);
create index on public.transactions (user_id, transaction_date desc);
create index on public.airtime_orders (user_id, transaction_date desc);

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.networks enable row level security;
alter table public.recipients enable row level security;
alter table public.transactions enable row level security;
alter table public.airtime_orders enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy networks_read on public.networks for select to authenticated using (true);
create policy networks_admin_ins on public.networks for insert to authenticated with check (public.is_admin());
create policy networks_admin_upd on public.networks for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy networks_admin_del on public.networks for delete to authenticated using (public.is_admin());

create policy recipients_own on public.recipients for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Orders/transactions: users can only READ their rows. All writes go through Edge Functions
-- (service role), so status rules and PIN hashing can't be bypassed from the browser.
create policy transactions_read on public.transactions for select to authenticated using (user_id = auth.uid());
create policy airtime_orders_read on public.airtime_orders for select to authenticated using (user_id = auth.uid());

-- ---------- privileges ----------
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.transactions, public.airtime_orders from authenticated;
-- users may edit only these profile columns (role is NOT among them)
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone, avatar_path, notifications_enabled, preferred_sim, mask_pin)
  on public.profiles to authenticated;

-- ---------- storage: private per-user avatars ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- seed ----------
insert into public.networks (network_name, ussd_template, is_active) values
  ('Econet','*123*{PIN}#',true), ('NetOne','*133*{PIN}#',true), ('Telecel','*123*{PIN}#',true);

-- Make yourself admin after signing up:
--   update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
