-- Nur lesend. Vor und nach draft.sql ausführen; ohne neue Aktivität müssen alle Zeilen gleich sein.
BEGIN TRANSACTION READ ONLY;
SELECT 'profiles: Anzahl, XP' AS was, count(*)::text AS anzahl, COALESCE(sum(xp), 0)::text AS summe FROM public.profiles
UNION ALL SELECT 'profiles: Rekorde und Serien', count(*)::text,
  md5(COALESCE(string_agg(md5((to_jsonb(p) - 'updated_at')::text), '' ORDER BY id), '')) FROM public.profiles p
UNION ALL SELECT 'workouts: Anzahl, Wiederholungen', count(*)::text, COALESCE(sum(count), 0)::text FROM public.workouts
UNION ALL SELECT 'daily_stats', count(*)::text,
  md5(COALESCE(string_agg(md5((to_jsonb(d) - 'updated_at')::text), '' ORDER BY to_jsonb(d)::text), '')) FROM public.daily_stats d
UNION ALL SELECT 'health_entries: Tage, Schritte', count(*)::text, COALESCE(sum(steps), 0)::text FROM public.health_entries
UNION ALL SELECT 'messages: Anzahl, Zeichen', count(*)::text, COALESCE(sum(char_length(content)), 0)::text FROM public.messages
UNION ALL SELECT 'clubs, Mitglieder', (SELECT count(*) FROM public.clubs)::text, (SELECT count(*) FROM public.club_members)::text
UNION ALL SELECT 'friendships', count(*)::text, '' FROM public.friendships;
ROLLBACK;
