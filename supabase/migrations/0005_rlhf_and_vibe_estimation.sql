-- 0005_rlhf_and_vibe_estimation.sql
-- TCO-Vibe Fortune Coach v2: UPDATE RLS policies + automatic profile creation trigger on auth.users

-- 1. Idempotent UPDATE RLS policies for user-owned tables
drop policy if exists "manse_charts_update_own" on manse_charts;
create policy "manse_charts_update_own"
  on manse_charts for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "major_luck_cycles_update_own" on major_luck_cycles;
create policy "major_luck_cycles_update_own"
  on major_luck_cycles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "vibe_checkins_update_own" on vibe_checkins;
create policy "vibe_checkins_update_own"
  on vibe_checkins for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "forecast_requests_update_own" on forecast_requests;
create policy "forecast_requests_update_own"
  on forecast_requests for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "context_tensors_update_own" on context_tensors;
create policy "context_tensors_update_own"
  on context_tensors for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "concept_states_update_own" on concept_states;
create policy "concept_states_update_own"
  on concept_states for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "risk_vectors_update_own" on risk_vectors;
create policy "risk_vectors_update_own"
  on risk_vectors for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "action_policies_update_own" on action_policies;
create policy "action_policies_update_own"
  on action_policies for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "forecast_outputs_update_own" on forecast_outputs;
create policy "forecast_outputs_update_own"
  on forecast_outputs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "safety_events_update_own" on safety_events;
create policy "safety_events_update_own"
  on safety_events for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "forecast_feedbacks_update_own" on forecast_feedbacks;
create policy "forecast_feedbacks_update_own"
  on forecast_feedbacks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. Auto-provision profiles row whenever a user (regular or anonymous) is created in auth.users
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 3. Backfill any existing auth.users lacking a profiles row
insert into public.profiles (user_id)
select id from auth.users
on conflict (user_id) do nothing;
