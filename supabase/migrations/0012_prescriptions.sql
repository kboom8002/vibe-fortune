-- 0012_prescriptions.sql
-- v3-aem-affect (FWP02): registry-backed SensoryPrescriptionV2, events, and closed-loop EffectObservations
alter table action_policies
  add column if not exists sensory_prescription_v2 jsonb;  -- preserves legacy sensory_prescription inside payload

create table if not exists prescriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_policy_id uuid not null references action_policies(id) on delete cascade,
  mode text not null check (mode in ('Expansion','Consolidation','Cleanup','Recovery')),
  target_vector jsonb not null,          -- L1 design value
  candidates jsonb not null,             -- [{stimulusRef, modality, conformanceLevel in (L2,L3), n>=10, explanation}]
  legacy_text jsonb,
  created_at timestamptz not null default now()
);

create table if not exists prescription_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prescription_id uuid not null references prescriptions(id) on delete cascade,
  stimulus_ref text not null,
  event_type text not null check (event_type in ('shown','confirm','decline')),
  preference_delta jsonb,
  occurred_at timestamptz not null default now(),
  constraint pe_delta_only_on_confirm check (event_type = 'confirm' or preference_delta is null)
);

create table if not exists effect_observations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prescription_id uuid not null references prescriptions(id) on delete cascade,
  stimulus_ref text not null,
  v_hat_before jsonb not null,
  v_hat_after jsonb,
  hours_between numeric check (hours_between is null or hours_between between 0 and 36),
  receipt_completed boolean,
  feedback_rating int check (feedback_rating between 1 and 5),
  confirmed boolean not null,
  axis_schema_version text not null,
  created_at timestamptz not null default now()
);

alter table prescriptions enable row level security;
alter table prescription_events enable row level security;
alter table effect_observations enable row level security;

drop policy if exists "rx_own" on prescriptions;
create policy "rx_own"
  on prescriptions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "pe_own" on prescription_events;
create policy "pe_own"
  on prescription_events for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "eo_own" on effect_observations;
create policy "eo_own"
  on effect_observations for select
  using (auth.uid() = user_id);

drop policy if exists "eo_insert_own" on effect_observations;
create policy "eo_insert_own"
  on effect_observations for insert
  with check (auth.uid() = user_id);
