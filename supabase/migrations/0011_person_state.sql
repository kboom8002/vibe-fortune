-- 0011_person_state.sql
-- v3-aem-affect (FWP01): dual-timescale PersonState store (never exposed in external export views, ADR F-02)
create table if not exists person_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  axis_schema_version text not null,
  crosswalk_version text,
  baseline_source text check (baseline_source in ('vbti_import','population','none')),
  v_bar jsonb not null,
  delta_v jsonb not null,
  sigma_diag jsonb not null,
  estimated_at timestamptz not null default now()
);

create index if not exists idx_person_states_user_time on person_states(user_id, estimated_at desc);

alter table person_states enable row level security;

drop policy if exists "person_states_select_own" on person_states;
create policy "person_states_select_own"
  on person_states for select
  using (auth.uid() = user_id);

drop policy if exists "person_states_insert_own" on person_states;
create policy "person_states_insert_own"
  on person_states for insert
  with check (auth.uid() = user_id);
-- update/delete managed only by state estimation worker or cascade on auth.users delete
