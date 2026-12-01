-- 0013_schema_isolation.sql
-- v3-aem-affect (FWP00/FWP04): isolate research and derived k>=20 aggregate schemas from product roles
create schema if not exists research;
create schema if not exists derived;

do $$ begin
  if not exists (select 1 from pg_roles where rolname='research_rw') then
    create role research_rw nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname='product_ro') then
    create role product_ro nologin;
  end if;
end $$;

-- Pseudonymized raw observations (birth data & manse chart columns strictly forbidden)
create table if not exists research.effect_observations_raw (
  id uuid primary key default gen_random_uuid(),
  user_pseudo text not null,            -- HMAC pseudonym; key isolated to research schema
  stimulus_ref text not null,
  mode text,
  v_hat_before jsonb,
  v_hat_after jsonb,
  hours_between numeric,
  receipt_completed boolean,
  feedback_rating int,
  confirmed boolean,
  axis_schema_version text,
  created_at timestamptz default now()
);

create table if not exists research.hf1_assignments (
  user_pseudo text not null,
  iso_week text not null,
  arm text not null check (arm in ('prior_on','prior_off')),
  assigned_at timestamptz default now(),
  primary key (user_pseudo, iso_week)
);

create table if not exists derived.effect_releases (
  release_id text primary key,
  stimulus_ref text not null,
  mode text,
  axis_schema_version text not null,
  delta_axes jsonb not null,            -- {axis:{mean,sd,n}}
  n_users int not null check (n_users >= 20),
  no_identifiers boolean not null default true check (no_identifiers),
  created_at timestamptz default now()
);

create or replace function derived.effect_releases_no_identifiers()
returns trigger
language plpgsql
set search_path = derived, public
as $$
declare k text;
begin
  for k in select jsonb_object_keys(new.delta_axes) loop
    if k ~* '(user|email|birth|name|hash)' then
      raise exception 'identifier-like key %', k;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_effect_releases_noid on derived.effect_releases;
create trigger trg_effect_releases_noid
  before insert or update on derived.effect_releases
  for each row execute function derived.effect_releases_no_identifiers();

grant usage on schema research to research_rw;
grant all on all tables in schema research to research_rw;
revoke all on schema research from product_ro, anon, authenticated;

grant usage on schema derived to product_ro, research_rw;
grant select on all tables in schema derived to product_ro;
