-- Linkboard & Side quest shared PostgreSQL schema (Phase 7 Design Suite integration)

create table if not exists linkboard_drafts (
  id          text primary key,
  owner_id    text not null default 'default',
  title       text not null,
  doc         jsonb not null,
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index if not exists idx_lb_drafts_owner on linkboard_drafts (owner_id, updated_at desc);
create index if not exists idx_lb_drafts_tags  on linkboard_drafts using gin ((doc -> 'tags'));

create table if not exists linkboard_parts (
  id          text primary key,
  kind        text not null default 'part', -- 'part' | 'subsystem'
  name        text not null,
  payload     jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists linkboard_interfaces (
  id          text primary key,
  name        text not null,
  payload     jsonb not null,
  updated_at  timestamptz not null default now()
);

create table if not exists linkboard_revisions (
  id          text primary key,
  drawing_id  text not null references linkboard_drafts(id) on delete cascade,
  parent_id   text,
  name        text not null,
  author      text not null default '',
  note        text not null default '',
  released    boolean not null default false,
  payload     jsonb not null,
  created_at  timestamptz not null default now()
);
create index if not exists idx_lb_revs_drawing on linkboard_revisions (drawing_id, created_at desc);

create table if not exists linkboard_assets (
  id           text primary key,
  content_type text not null default 'application/octet-stream',
  size_bytes   bigint not null,
  data         bytea not null,
  created_at   timestamptz not null default now()
);
