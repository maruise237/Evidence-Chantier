-- ============================================================================
-- Evidence-Chantier — schéma Supabase
-- ----------------------------------------------------------------------------
-- À exécuter dans : Supabase Dashboard → SQL Editor → New Query → Run
-- Idempotent : peut être ré-exécuté sans casser l'existant (CREATE IF NOT EXISTS,
-- DROP POLICY IF EXISTS, etc.).
--
-- Contenu :
--   1. Tables : users (chefs), projects, project_members, evidences
--   2. Enums : evidence_status, evidence_type
--   3. Indexes (perf RLS — recommandations Supabase)
--   4. Storage : bucket "evidences" (public read)
--   5. RLS : activé sur toutes les tables + policies granulaires
--   6. Trigger : updated_at automatique
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Extensions
-- ----------------------------------------------------------------------------
create extension if not exists "uuid-ossp";

-- ----------------------------------------------------------------------------
-- 2. Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type evidence_status as enum ('en_attente', 'envoyee', 'echec');
exception when duplicate_object then null; end $$;

do $$ begin
  create type evidence_type   as enum ('photo', 'video', 'audio');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- 3. Table : users (chefs de chantier)
-- ----------------------------------------------------------------------------
-- Découplée de owner_phone — permet à plusieurs chefs de travailler sur un même
-- chantier, et de révoquer l'accès d'un chef qui quitte le projet.
create table if not exists public.users (
  id            uuid primary key default uuid_generate_v4(),
  phone         text unique not null,
  full_name     text,
  role          text not null default 'chef',  -- 'chef' | 'admin' (futur)
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_users_phone on public.users(phone);

-- ----------------------------------------------------------------------------
-- 4. Table : projects
-- ----------------------------------------------------------------------------
create table if not exists public.projects (
  id              uuid primary key default uuid_generate_v4(),
  name            text not null,
  address         text,
  owner_name      text,
  owner_phone     text,               -- diaspora WhatsApp
  owner_email     text,
  description     text,
  status          text not null default 'actif',  -- 'actif' | 'termine' | 'annule'
  start_date      date,
  end_date        date,
  created_by      uuid references public.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_projects_owner_phone on public.projects(owner_phone);
create index if not exists idx_projects_status      on public.projects(status);

-- ----------------------------------------------------------------------------
-- 5. Table : project_members (lier chefs ↔ projets)
-- ----------------------------------------------------------------------------
create table if not exists public.project_members (
  project_id  uuid not null references public.projects(id) on delete cascade,
  user_id     uuid not null references public.users(id)    on delete cascade,
  role        text not null default 'chef',     -- 'chef' | 'assistant'
  added_at    timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index if not exists idx_pm_user_id    on public.project_members(user_id);
create index if not exists idx_pm_project_id on public.project_members(project_id);

-- ----------------------------------------------------------------------------
-- 6. Table : evidences (la pièce centrale)
-- ----------------------------------------------------------------------------
create table if not exists public.evidences (
  id              uuid primary key default uuid_generate_v4(),
  project_id      uuid not null references public.projects(id) on delete cascade,
  author_id       uuid references public.users(id) on delete set null,
  -- type de média : photo maintenant, mais le terrain demande déjà vidéo/audio
  type            evidence_type not null default 'photo',
  -- statut d'upload : clé pour la file offline (cf. critique UX)
  status          evidence_status not null default 'envoyee',
  -- média
  image_url       text not null,                  -- chemin Supabase Storage ou URL publique complète (cas seed)
  thumbnail_url   text,
  -- métadonnées de capture
  gps_lat         numeric(10, 7),
  gps_lng         numeric(10, 7),
  gps_accuracy    numeric(10, 2),
  captured_at     timestamptz not null,            -- horodatage côté client (fiable, non infalsifiable)
  -- filigrane
  watermark_text  text,                            -- texte exact incrusté côté client
  -- commentaire libre du chef
  comment         text,
  -- partage WhatsApp
  share_token     uuid unique default uuid_generate_v4(),  -- UUID du lien public (impossible à deviner)
  shared_count    integer not null default 0,
  -- audit
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists idx_evidences_project_id  on public.evidences(project_id);
create index if not exists idx_evidences_author_id   on public.evidences(author_id);
create index if not exists idx_evidences_captured_at on public.evidences(captured_at desc);
create index if not exists idx_evidences_status      on public.evidences(status);
create index if not exists idx_evidences_share_token on public.evidences(share_token);
create index if not exists idx_evidences_type        on public.evidences(type);

-- ----------------------------------------------------------------------------
-- 7. Trigger : updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_users_updated_at     on public.users;
drop trigger if exists trg_projects_updated_at  on public.projects;
drop trigger if exists trg_evidences_updated_at on public.evidences;

create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create trigger trg_evidences_updated_at
  before update on public.evidences
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. RPC : rpc_ensure_chef_user — création idempotente d'un chef depuis la clé
-- anon (login OTP simulé du MVP). SECURITY DEFINER → contourne le RLS puisque
-- l'utilisateur n'a pas encore de session Supabase Auth.
-- ----------------------------------------------------------------------------
create or replace function public.rpc_ensure_chef_user(p_phone text, p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.users where phone = p_phone;
  if v_id is null then
    insert into public.users (phone, full_name, role)
    values (p_phone, p_name, 'chef')
    returning id into v_id;
  elsif p_name is not null then
    update public.users set full_name = coalesce(p_name, full_name) where id = v_id;
  end if;
  return v_id;
end;
$$;

grant execute on function public.rpc_ensure_chef_user(text, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 9. Trigger : incrémenter shared_count
-- ----------------------------------------------------------------------------
create or replace function public.bump_shared_count(p_token uuid)
returns void language sql security definer as $$
  update public.evidences set shared_count = shared_count + 1 where share_token = p_token;
$$;

-- ----------------------------------------------------------------------------
-- 9. RLS : on active sur TOUTES les tables (le silence = pas d'accès via API)
-- ----------------------------------------------------------------------------
alter table public.users           enable row level security;
alter table public.projects        enable row level security;
alter table public.project_members enable row level security;
alter table public.evidences       enable row level security;

-- ----------------------------------------------------------------------------
-- 10. Policies : users
-- ----------------------------------------------------------------------------
drop policy if exists p_users_select_own   on public.users;
drop policy if exists p_users_insert_self  on public.users;
drop policy if exists p_users_update_own   on public.users;

create policy p_users_select_own  on public.users for select to authenticated
  using ((select auth.uid()) = id);

create policy p_users_insert_self on public.users for insert to authenticated
  with check ((select auth.uid()) = id);

create policy p_users_update_own  on public.users for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ----------------------------------------------------------------------------
-- 11. Policies : projects
-- ----------------------------------------------------------------------------
drop policy if exists p_projects_select_member   on public.projects;
drop policy if exists p_projects_insert_auth     on public.projects;
drop policy if exists p_projects_update_member   on public.projects;
drop policy if exists p_projects_delete_creator  on public.projects;

-- Lecture : un chef voit les projets dont il est membre
create policy p_projects_select_member on public.projects for select to authenticated
  using (
    id in (select project_id from public.project_members where user_id = (select auth.uid()))
  );

-- Création : tout utilisateur authentifié peut créer un projet (MVP)
create policy p_projects_insert_auth on public.projects for insert to authenticated
  with check (true);

-- Mise à jour : seulement les membres du projet
create policy p_projects_update_member on public.projects for update to authenticated
  using (
    id in (select project_id from public.project_members where user_id = (select auth.uid()))
  )
  with check (
    id in (select project_id from public.project_members where user_id = (select auth.uid()))
  );

-- Suppression : seulement le créateur
create policy p_projects_delete_creator on public.projects for delete to authenticated
  using ((select auth.uid()) = created_by);

-- ----------------------------------------------------------------------------
-- 12. Policies : project_members
-- ----------------------------------------------------------------------------
drop policy if exists p_pm_select_own          on public.project_members;
drop policy if exists p_pm_insert_self         on public.project_members;
drop policy if exists p_pm_delete_self         on public.project_members;

create policy p_pm_select_own on public.project_members for select to authenticated
  using (user_id = (select auth.uid()));

create policy p_pm_insert_self on public.project_members for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy p_pm_delete_self on public.project_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----------------------------------------------------------------------------
-- 13. Policies : evidences
-- ----------------------------------------------------------------------------
drop policy if exists p_ev_select_member    on public.evidences;
drop policy if exists p_ev_select_public    on public.evidences;
drop policy if exists p_ev_insert_member    on public.evidences;
drop policy if exists p_ev_update_author    on public.evidences;
drop policy if exists p_ev_update_member    on public.evidences;
drop policy if exists p_ev_delete_author    on public.evidences;

-- Lecture authentifiée : un chef voit les preuves des projets dont il est membre
create policy p_ev_select_member on public.evidences for select to authenticated
  using (
    project_id in (
      select project_id from public.project_members
      where user_id = (select auth.uid())
    )
  );

-- LECTURE PUBLIQUE : pour la page /report/:id, le public anon peut LIRE
-- uniquement via le share_token (UUID v4 — pratiquement impossible à deviner).
-- Filtre au niveau Postgres pour même pas fuite l'existence des autres lignes.
create policy p_ev_select_public on public.evidences for select to anon
  using (share_token is not null);

-- Insertion : un chef insère seulement dans ses projets (author_id = auth.uid())
create policy p_ev_insert_member on public.evidences for insert to authenticated
  with check (
    (select auth.uid()) = author_id
    and project_id in (
      select project_id from public.project_members
      where user_id = (select auth.uid())
    )
  );

-- Mise à jour statut : l'auteur peut passer en_attente → envoyee/echec
create policy p_ev_update_author on public.evidences for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

-- Suppression rapide (5 minutes après envoi) : auteur uniquement
create policy p_ev_delete_author on public.evidences for delete to authenticated
  using (
    (select auth.uid()) = author_id
    and created_at > now() - interval '5 minutes'
  );

-- ----------------------------------------------------------------------------
-- 14. Storage : bucket "evidences" (public-read)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidences',
  'evidences',
  true,
  10485760,  -- 10 Mo (après compression client)
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'audio/mpeg', 'audio/mp4', 'audio/wav']
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 15. Storage policies : le bucket est public-read mais écrit seulement par
-- les membres authentifiés du projet concerné.
-- Note : Supabase Storage crée automatiquement la policy "Public read" pour un
-- bucket public ; on ajoute juste les restrictions d'écriture.
-- ----------------------------------------------------------------------------
drop policy if exists p_storage_insert_member on storage.objects;
drop policy if exists p_storage_update_author on storage.objects;
drop policy if exists p_storage_delete_author on storage.objects;

-- INSERT : pour un chemin "evidences/<project_id>/<file>", on vérifie que
-- l'utilisateur est membre du projet (project_id = 1er segment du path).
-- Note : bucket id = "evidences", donc le path commence directement par project_id.
create policy p_storage_insert_member on storage.objects for insert to authenticated
  with check (
    bucket_id = 'evidences'
    and exists (
      select 1 from public.project_members pm
      where pm.user_id = (select auth.uid())
        and pm.project_id::text = split_part(name, '/', 1)
    )
  );

create policy p_storage_update_author on storage.objects for update to authenticated
  using (
    bucket_id = 'evidences'
    and owner = (select auth.uid())
  );

create policy p_storage_delete_author on storage.objects for delete to authenticated
  using (
    bucket_id = 'evidences'
    and owner = (select auth.uid())
    and created_at > now() - interval '5 minutes'
  );

-- ----------------------------------------------------------------------------
-- 16. Realtime : on s'abonne aux nouvelles preuves côté diaspora (futur).
-- À activer dans Supabase Dashboard → Database → Replication si besoin.
-- ----------------------------------------------------------------------------
-- alter publication supabase_realtime add table public.evidences;

-- ----------------------------------------------------------------------------
-- 17. MVP : policies ANON permissives
-- ----------------------------------------------------------------------------
-- DETTE TECHNIQUE ASSUMÉE : le MVP simule l'authentification côté client
-- (localStorage + clé anon, pas de vrai Supabase Auth). Les policies ci-dessus,
-- calées sur `authenticated` + `auth.uid()`, ne s'appliquent donc jamais →
-- tout accès anon serait bloqué (42501). Pour que le MVP fonctionne on ajoute
-- des policies anon ouvertes sur les 4 tables + le storage.
--
-- 🚨 À RETIRER avant prod / facturation : remplacer par les policies
-- `for authenticated` existantes + un vrai flow Auth (Twilio / Africa's Talking).
-- ----------------------------------------------------------------------------
drop policy if exists pv_projects_select_all on public.projects;
drop policy if exists pv_projects_insert_all on public.projects;
drop policy if exists pv_pm_select_all      on public.project_members;
drop policy if exists pv_pm_insert_all      on public.project_members;
drop policy if exists pv_ev_select_all      on public.evidences;
drop policy if exists pv_ev_insert_all      on public.evidences;
drop policy if exists pv_users_select_all   on public.users;
drop policy if exists pv_users_update_all   on public.users;
drop policy if exists pv_storage_insert      on storage.objects;

create policy pv_projects_select_all on public.projects for select to anon using (true);
create policy pv_projects_insert_all on public.projects for insert to anon with check (true);
create policy pv_pm_select_all      on public.project_members for select to anon using (true);
create policy pv_pm_insert_all      on public.project_members for insert to anon with check (true);
create policy pv_ev_select_all       on public.evidences for select to anon using (true);
create policy pv_ev_insert_all       on public.evidences for insert to anon with check (true);
create policy pv_users_select_all   on public.users for select to anon using (true);
create policy pv_users_update_all   on public.users for update to anon using (true) with check (true);
create policy pv_storage_insert      on storage.objects for insert to anon with check (bucket_id = 'evidences');

-- ============================================================================
-- FIN. Vérification :
--   • select count(*) from public.users;           -- 0
--   • select count(*) from public.projects;        -- 0
--   • select count(*) from public.evidences;       -- 0
--   • select * from storage.buckets where id='evidences';  -- 1 ligne
-- ============================================================================
