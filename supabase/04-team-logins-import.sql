-- Einmal-Hilfe: alle vorhandenen Supabase-Konten in die Login-Auswahl der Team-Verwaltung übernehmen.
insert into public.team_logins (user_id, email)
select id, coalesce(email, '') from auth.users
on conflict (user_id) do nothing;
