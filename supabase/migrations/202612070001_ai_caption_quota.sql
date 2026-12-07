-- Server-side quota for authenticated AI caption generation.
begin;

create table if not exists public.ai_daily_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (user_id, usage_date)
);

alter table public.ai_daily_usage enable row level security;
revoke all on table public.ai_daily_usage from anon, authenticated;

create or replace function public.consume_ai_caption_quota()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  updated_count integer;
  utc_today date := (now() at time zone 'utc')::date;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.ai_daily_usage (user_id, usage_date, request_count)
  values (current_user_id, utc_today, 1)
  on conflict (user_id, usage_date)
  do update set request_count = public.ai_daily_usage.request_count + 1
  where public.ai_daily_usage.request_count < 20
  returning request_count into updated_count;

  return updated_count is not null;
end;
$$;

revoke all on function public.consume_ai_caption_quota() from public, anon;
grant execute on function public.consume_ai_caption_quota() to authenticated;

commit;
