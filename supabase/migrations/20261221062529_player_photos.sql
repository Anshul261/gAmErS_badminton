-- One photo per player for the player cards. Files live in a private bucket; this table says which file is current.
create table public.player_photos (
  player_id uuid primary key references public.players(id) on delete cascade,
  path text not null check (path ~ ('^' || player_id::text || '/[0-9a-f-]{36}\.jpg$')),
  updated_by uuid not null default auth.uid(),
  updated_at timestamptz not null default pg_catalog.now()
);

create trigger player_photos_identity before update on public.player_photos
  for each row execute function public.guard_row_identity('player_id');

alter table public.player_photos enable row level security;

-- Like players: every signed-in account shares the court and may set or clear any photo, attributed to the caller.
create policy player_photos_select on public.player_photos for select to authenticated using (true);
create policy player_photos_insert on public.player_photos for insert to authenticated
  with check (updated_by = (select auth.uid()));
create policy player_photos_update on public.player_photos for update to authenticated
  using (true) with check (updated_by = (select auth.uid()));
create policy player_photos_delete on public.player_photos for delete to authenticated using (true);

revoke all on table public.player_photos from public, anon, authenticated;
grant select, insert, update, delete on public.player_photos to authenticated;

-- Private bucket: cropped JPEG files up to 1 MB, read through signed URLs by signed-in accounts only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', false, 1048576, array['image/jpeg']);

create policy player_photos_objects_select on storage.objects for select to authenticated
  using (bucket_id = 'player-photos');
-- Uploads go under an existing player's folder. Files are never overwritten: each upload gets a new name.
create policy player_photos_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'player-photos' and (storage.foldername(name))[1] in (select id::text from public.players));
create policy player_photos_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'player-photos');
