-- 0010_axis_schema_version.sql
-- v3-aem-affect (FWP00): track axis_schema_version and form_version on vibe tables
alter table vibe_checkins
  add column if not exists axis_schema_version text
  check (axis_schema_version is null or axis_schema_version ~ '^[0-9]+\.[0-9]+-(candidate|confirmed)-[0-9]+$');

alter table vibe_checkins
  add column if not exists form_version text not null default '1.0';

alter table vibe_history
  add column if not exists axis_schema_version text
  check (axis_schema_version is null or axis_schema_version ~ '^[0-9]+\.[0-9]+-(candidate|confirmed)-[0-9]+$');

alter table vibe_history
  add column if not exists form_version text default '1.0';
