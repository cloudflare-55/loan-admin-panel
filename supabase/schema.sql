-- =====================================================================
-- Loan Admin Panel — Supabase schema
-- Supabase → SQL Editor → New query → poora paste karein → Run (sirf ek baar)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Customers (har signup par khud ban jata hai) ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  email       text,
  phone       text,
  cnic        text,
  created_at  timestamptz not null default now()
);

-- ---------- Admins ----------
create table if not exists public.admins (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Loan applications ----------
create table if not exists public.loan_applications (
  id               uuid primary key default gen_random_uuid(),
  app_no           bigint generated always as identity unique,
  user_id          uuid not null references public.profiles(id) on delete cascade,
  status           text not null default 'draft'
                   check (status in ('draft','pending','approved','rejected','disbursed','completed')),
  -- personal
  full_name        text,
  father_name      text,
  cnic             text,
  dob              date,
  gender           text,
  phone            text,
  email            text,
  address          text,
  city             text,
  -- employment
  employment_type  text,
  employer         text,
  monthly_income   numeric,
  -- loan
  loan_amount      numeric,
  tenure_months    int,
  purpose          text,
  approved_amount  numeric,
  interest_rate    numeric,
  -- bank
  bank_name        text,
  account_title    text,
  account_number   text,
  -- koi bhi extra form fields
  extra            jsonb not null default '{}'::jsonb,
  -- admin
  rejection_reason text,
  admin_note       text,
  submitted_at     timestamptz,
  reviewed_at      timestamptz,
  reviewed_by      uuid references auth.users(id) on delete set null,
  disbursed_at     timestamptz,
  completed_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists loan_applications_status_idx  on public.loan_applications(status);
create index if not exists loan_applications_user_idx    on public.loan_applications(user_id);
create index if not exists loan_applications_created_idx on public.loan_applications(created_at desc);

-- ---------- Documents (files Storage bucket "loan-documents" mein) ----------
create table if not exists public.application_documents (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.loan_applications(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  doc_type        text not null,           -- e.g. cnic_front, cnic_back, selfie, salary_slip, bank_statement
  file_path       text not null,           -- storage path: <user_id>/<application_id>/<file>
  file_name       text,
  created_at      timestamptz not null default now()
);
create index if not exists application_documents_app_idx on public.application_documents(application_id);

-- ---------- History / timeline ----------
create table if not exists public.application_events (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid not null references public.loan_applications(id) on delete cascade,
  actor_id        uuid references auth.users(id) on delete set null,
  action          text not null,
  from_status     text,
  to_status       text,
  note            text,
  created_at      timestamptz not null default now()
);
create index if not exists application_events_app_idx on public.application_events(application_id, created_at desc);

-- ---------- Website ke andar notifications ----------
create table if not exists public.notifications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles(id) on delete cascade,
  application_id  uuid references public.loan_applications(id) on delete cascade,
  title           text not null,
  message         text not null,
  type            text not null default 'info',
  is_read         boolean not null default false,
  created_at      timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);

-- =====================================================================
-- Triggers
-- =====================================================================

-- Naya signup → profile
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
          new.email,
          coalesce(new.phone, new.raw_user_meta_data->>'phone'))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Pehle se bane users ke profiles
insert into public.profiles (id, full_name, email, phone, created_at)
select u.id, coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
       u.email, coalesce(u.phone, u.raw_user_meta_data->>'phone'), u.created_at
from auth.users u
on conflict (id) do nothing;

-- Guard: customer sirf draft/rejected application edit kar sakta hai, admin fields nahi badal sakta
create or replace function public.loan_app_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  admin boolean := public.is_admin() or auth.uid() is null;  -- uid null = SQL editor / service role
begin
  new.updated_at := now();

  if tg_op = 'INSERT' then
    if not admin then
      if new.user_id is distinct from auth.uid() then raise exception 'Not allowed'; end if;
      if new.status not in ('draft','pending') then raise exception 'Invalid status'; end if;
      new.approved_amount := null; new.interest_rate := null; new.rejection_reason := null;
      new.admin_note := null; new.reviewed_at := null; new.reviewed_by := null;
      new.disbursed_at := null; new.completed_at := null;
    end if;
    if new.status = 'pending' then new.submitted_at := now(); end if;
    return new;
  end if;

  if not admin then
    if old.status not in ('draft','rejected') then
      raise exception 'This application is under review and cannot be edited';
    end if;
    if new.status not in ('draft','pending') then raise exception 'Invalid status'; end if;
    new.user_id := old.user_id;
    new.approved_amount := old.approved_amount; new.interest_rate := old.interest_rate;
    new.rejection_reason := old.rejection_reason; new.admin_note := old.admin_note;
    new.reviewed_at := old.reviewed_at; new.reviewed_by := old.reviewed_by;
    new.disbursed_at := old.disbursed_at; new.completed_at := old.completed_at;
  elsif new.status is distinct from old.status then
    if new.status in ('approved','rejected') then
      new.reviewed_at := now(); new.reviewed_by := auth.uid();
    end if;
    if new.status = 'disbursed' then new.disbursed_at := coalesce(new.disbursed_at, now()); end if;
    if new.status = 'completed' then new.completed_at := now(); end if;
  end if;

  if new.status = 'pending' and old.status is distinct from 'pending' then
    new.submitted_at := now();
  end if;
  return new;
end $$;

drop trigger if exists loan_app_guard_trg on public.loan_applications;
create trigger loan_app_guard_trg before insert or update on public.loan_applications
  for each row execute function public.loan_app_guard();

-- History + customer notification
create or replace function public.loan_app_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  t text; m text;
  amt text;
begin
  if tg_op = 'INSERT' then
    insert into public.application_events (application_id, actor_id, action, to_status)
    values (new.id, auth.uid(), case when new.status = 'pending' then 'submitted' else 'created' end, new.status);
    return null;
  end if;

  amt := to_char(coalesce(new.approved_amount, new.loan_amount, 0), 'FM999,999,999,990');

  if new.status is distinct from old.status then
    insert into public.application_events (application_id, actor_id, action, from_status, to_status, note)
    values (new.id, auth.uid(),
            case when old.status = 'rejected' and new.status = 'pending' then 'resubmitted'
                 when new.status = 'pending' then 'submitted'
                 else 'status_changed' end,
            old.status, new.status,
            case when new.status = 'rejected' then new.rejection_reason
                 when new.status in ('approved','disbursed','completed') then new.admin_note end);

    if new.status = 'approved' then
      t := 'Application approved';
      m := format('Congratulations! Your loan application #%s has been approved for Rs %s.', new.app_no, amt);
    elsif new.status = 'rejected' then
      t := 'Application needs changes';
      m := format('Your loan application #%s was not approved. Reason: %s. Please correct the form and submit it again.',
                  new.app_no, coalesce(nullif(new.rejection_reason, ''), '-'));
    elsif new.status = 'disbursed' then
      t := 'Loan disbursed';
      m := format('Rs %s for application #%s has been sent to your account.', amt, new.app_no);
    elsif new.status = 'completed' then
      t := 'Loan completed';
      m := format('Your loan for application #%s is now marked as completed. Thank you!', new.app_no);
    end if;

    if t is not null then
      insert into public.notifications (user_id, application_id, title, message, type)
      values (new.user_id, new.id, t, m, new.status);
    end if;

  elsif (public.is_admin() or auth.uid() is null)
        and (new.loan_amount, new.tenure_months, new.approved_amount, new.interest_rate, new.purpose)
            is distinct from
            (old.loan_amount, old.tenure_months, old.approved_amount, old.interest_rate, old.purpose) then
    insert into public.application_events (application_id, actor_id, action, from_status, to_status, note)
    values (new.id, auth.uid(), 'loan_modified', old.status, new.status,
            format('Amount %s → %s, Tenure %s → %s months, Approved %s → %s, Rate %s → %s',
                   coalesce(old.loan_amount::text,'-'), coalesce(new.loan_amount::text,'-'),
                   coalesce(old.tenure_months::text,'-'), coalesce(new.tenure_months::text,'-'),
                   coalesce(old.approved_amount::text,'-'), coalesce(new.approved_amount::text,'-'),
                   coalesce(old.interest_rate::text,'-'), coalesce(new.interest_rate::text,'-')));
    insert into public.notifications (user_id, application_id, title, message, type)
    values (new.user_id, new.id, 'Loan details updated',
            format('The loan details of your application #%s were updated. Amount: Rs %s, Tenure: %s months.',
                   new.app_no, amt, coalesce(new.tenure_months::text, '-')),
            'info');
  end if;
  return null;
end $$;

drop trigger if exists loan_app_after_trg on public.loan_applications;
create trigger loan_app_after_trg after insert or update on public.loan_applications
  for each row execute function public.loan_app_after();

-- =====================================================================
-- Dashboard counts (sirf admin)
-- =====================================================================
create or replace function public.admin_stats(p_from timestamptz default null, p_to timestamptz default null)
returns json language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select json_build_object(
    'total',      count(*),
    'draft',      count(*) filter (where status = 'draft'),
    'pending',    count(*) filter (where status = 'pending'),
    'approved',   count(*) filter (where status = 'approved'),
    'disbursed',  count(*) filter (where status = 'disbursed'),
    'completed',  count(*) filter (where status = 'completed'),
    'rejected',   count(*) filter (where status = 'rejected'),
    'requested_amount', coalesce(sum(loan_amount) filter (where status <> 'draft'), 0),
    'disbursed_amount', coalesce(sum(coalesce(approved_amount, loan_amount)) filter (where status in ('disbursed','completed')), 0),
    'customers', (select count(*) from public.profiles p
                  where not exists (select 1 from public.admins a where a.user_id = p.id)
                    and (p_from is null or p.created_at >= p_from)
                    and (p_to   is null or p.created_at <  p_to))
  ) into r
  from public.loan_applications
  where (p_from is null or created_at >= p_from)
    and (p_to   is null or created_at <  p_to);
  return r;
end $$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles              enable row level security;
alter table public.admins                enable row level security;
alter table public.loan_applications     enable row level security;
alter table public.application_documents enable row level security;
alter table public.application_events    enable row level security;
alter table public.notifications         enable row level security;

drop policy if exists "profiles read"   on public.profiles;
drop policy if exists "profiles update" on public.profiles;
create policy "profiles read"   on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles update" on public.profiles for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

drop policy if exists "admins read" on public.admins;
create policy "admins read" on public.admins for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "apps read"   on public.loan_applications;
drop policy if exists "apps insert" on public.loan_applications;
drop policy if exists "apps update" on public.loan_applications;
drop policy if exists "apps delete" on public.loan_applications;
create policy "apps read"   on public.loan_applications for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "apps insert" on public.loan_applications for insert to authenticated with check (user_id = auth.uid() or public.is_admin());
create policy "apps update" on public.loan_applications for update to authenticated using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy "apps delete" on public.loan_applications for delete to authenticated using (public.is_admin() or (user_id = auth.uid() and status = 'draft'));

drop policy if exists "docs read"   on public.application_documents;
drop policy if exists "docs insert" on public.application_documents;
drop policy if exists "docs delete" on public.application_documents;
create policy "docs read"   on public.application_documents for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "docs insert" on public.application_documents for insert to authenticated with check (
  public.is_admin() or (user_id = auth.uid() and exists (
    select 1 from public.loan_applications a
    where a.id = application_id and a.user_id = auth.uid() and a.status in ('draft','rejected'))));
create policy "docs delete" on public.application_documents for delete to authenticated using (
  public.is_admin() or (user_id = auth.uid() and exists (
    select 1 from public.loan_applications a
    where a.id = application_id and a.user_id = auth.uid() and a.status in ('draft','rejected'))));

drop policy if exists "events read" on public.application_events;
create policy "events read" on public.application_events for select to authenticated using (
  public.is_admin() or exists (select 1 from public.loan_applications a where a.id = application_id and a.user_id = auth.uid()));

drop policy if exists "notif read"   on public.notifications;
drop policy if exists "notif update" on public.notifications;
drop policy if exists "notif insert" on public.notifications;
drop policy if exists "notif delete" on public.notifications;
create policy "notif read"   on public.notifications for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "notif update" on public.notifications for update to authenticated using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy "notif insert" on public.notifications for insert to authenticated with check (public.is_admin());
create policy "notif delete" on public.notifications for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- =====================================================================
-- Storage bucket (private) for documents
-- =====================================================================
insert into storage.buckets (id, name, public) values ('loan-documents', 'loan-documents', false)
on conflict (id) do nothing;

drop policy if exists "loan docs read"   on storage.objects;
drop policy if exists "loan docs upload" on storage.objects;
drop policy if exists "loan docs delete" on storage.objects;
create policy "loan docs read" on storage.objects for select to authenticated using (
  bucket_id = 'loan-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "loan docs upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'loan-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "loan docs delete" on storage.objects for delete to authenticated using (
  bucket_id = 'loan-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- =====================================================================
-- Realtime (admin panel aur customer bell khud update hon)
-- =====================================================================
do $$ begin
  alter publication supabase_realtime add table public.loan_applications;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;

-- =====================================================================
-- APNE AAP KO ADMIN BANAYEIN (email badal kar alag se chalayein):
-- insert into public.admins (user_id) select id from auth.users where email = 'admin@example.com';
-- =====================================================================
