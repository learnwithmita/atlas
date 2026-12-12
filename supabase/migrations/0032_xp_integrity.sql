-- ============================================================================
-- Atlas — XP and streak integrity.
--
-- Before this, a signed-in student could (with the public anon key):
--   * PATCH their own profile row and set xp / streak to anything,
--   * write their own daily_activity rows, and
--   * call touch_streak() with any p_xp.
--
-- After this, XP only moves through touch_streak(), which limits each call and
-- each day. The "Load sample progress" function is removed.
--
-- Re-runnable. Run AFTER 0001.
-- ============================================================================

-- 1. Block direct edits. NOT security definer: inside the definer functions
--    current_user is the function owner, so they pass; API requests arrive as
--    'authenticated' or 'anon' and are refused.
create or replace function public.guard_profile_progress()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.xp is distinct from old.xp
    or new.current_streak is distinct from old.current_streak
    or new.longest_streak is distinct from old.longest_streak
    or new.last_active_date is distinct from old.last_active_date
  ) then
    raise exception 'progress can only change by studying'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_progress on public.profiles;
create trigger trg_guard_profile_progress
  before update on public.profiles
  for each row
  execute function public.guard_profile_progress();

-- 2. Students may read their activity, not write it.
drop policy if exists "activity_own" on daily_activity;
create policy "activity_own" on daily_activity
  for select using (user_id = auth.uid());

-- 3. Cap what one call, and one day, can award.
create or replace function public.touch_streak(p_xp int default 10, p_minutes int default 1)
returns table (current_streak int, longest_streak int, xp int)
language plpgsql security definer set search_path = public as $$
declare
  v_last date;
  v_streak int;
  v_longest int;
  v_today date := (now() at time zone 'Asia/Singapore')::date;
  v_done int;
  v_xp int;
  v_minutes int := least(greatest(coalesce(p_minutes, 0), 0), 30);
  c_daily_cap constant int := 500;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  select last_active_date, profiles.current_streak, profiles.longest_streak
    into v_last, v_streak, v_longest
  from profiles where id = auth.uid() for update;

  select coalesce(sum(d.xp), 0) into v_done
  from daily_activity d where d.user_id = auth.uid() and d.day = v_today;

  v_xp := least(greatest(coalesce(p_xp, 0), 0), 100);
  v_xp := least(v_xp, greatest(c_daily_cap - v_done, 0));

  if v_last = v_today then
    null; -- already counted today
  elsif v_last = v_today - 1 then
    v_streak := coalesce(v_streak,0) + 1;
  else
    v_streak := 1;
  end if;

  v_longest := greatest(coalesce(v_longest,0), v_streak);

  update profiles
     set current_streak = v_streak,
         longest_streak = v_longest,
         last_active_date = v_today,
         xp = profiles.xp + v_xp
   where id = auth.uid();

  insert into daily_activity (user_id, day, xp, minutes)
  values (auth.uid(), v_today, v_xp, v_minutes)
  on conflict (user_id, day)
  do update set xp = daily_activity.xp + excluded.xp,
                minutes = daily_activity.minutes + excluded.minutes;

  return query select v_streak, v_longest, (select profiles.xp from profiles where id = auth.uid());
end $$;

-- 4. Remove sample progress: any signed-in student could call it for free XP.
drop function if exists public.seed_demo_progress();
