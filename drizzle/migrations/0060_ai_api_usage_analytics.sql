-- Actual provider usage is separate from the school's AI credit ledger.
create table if not exists public.ai_api_usage (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete set null,
  operation text not null default 'curriculum_planner',
  model text not null,
  provider_request_id text,
  input_tokens bigint not null default 0 check (input_tokens >= 0),
  output_tokens bigint not null default 0 check (output_tokens >= 0),
  cached_input_tokens bigint not null default 0 check (cached_input_tokens >= 0),
  reasoning_tokens bigint not null default 0 check (reasoning_tokens >= 0),
  input_rate_usd_per_million numeric(14,6) not null,
  output_rate_usd_per_million numeric(14,6) not null,
  cached_input_rate_usd_per_million numeric(14,6) not null,
  estimated_cost_usd numeric(14,8) not null default 0,
  usage_status text not null default 'recorded' check (usage_status in ('recorded','missing_usage','failed')),
  created_at timestamptz not null default now()
);
create index if not exists ai_api_usage_created_idx on public.ai_api_usage(created_at desc);
create index if not exists ai_api_usage_school_created_idx on public.ai_api_usage(school_id, created_at desc);
alter table public.ai_api_usage enable row level security;
revoke all on public.ai_api_usage from anon, authenticated;
grant select on public.ai_api_usage to authenticated;
grant insert, select on public.ai_api_usage to service_role;
create policy "System admins read AI API usage" on public.ai_api_usage
  for select to authenticated using (public.is_system_admin(auth.uid()));

create or replace function public.ai_api_cost_overview()
returns table(
  request_count bigint,
  input_tokens bigint,
  output_tokens bigint,
  cached_input_tokens bigint,
  estimated_cost_usd numeric,
  schools_with_usage bigint,
  platform_unattributed_cost_usd numeric
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_system_admin(auth.uid()) then
    raise exception 'Only system administrators can view AI API cost analytics';
  end if;
  return query
  select count(*)::bigint,
    coalesce(sum(u.input_tokens),0)::bigint,
    coalesce(sum(u.output_tokens),0)::bigint,
    coalesce(sum(u.cached_input_tokens),0)::bigint,
    coalesce(sum(u.estimated_cost_usd),0)::numeric,
    count(distinct u.school_id)::bigint,
    coalesce(sum(u.estimated_cost_usd) filter (where u.school_id is null),0)::numeric
  from public.ai_api_usage u
  where u.usage_status = 'recorded';
end $$;
revoke execute on function public.ai_api_cost_overview() from public, anon;
grant execute on function public.ai_api_cost_overview() to authenticated, service_role;
