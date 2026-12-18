CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  avatar_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (display_name, avatar_path, updated_at) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own profile" ON public.profiles
  FOR SELECT TO authenticated USING (id = (select auth.uid()));
CREATE POLICY "Users update their own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

CREATE TABLE public.wallets (
  user_id uuid PRIMARY KEY,
  coins integer NOT NULL DEFAULT 25 CHECK (coins >= 0),
  last_daily_claim date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wallets TO authenticated;
GRANT ALL ON public.wallets TO service_role;
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own wallet" ON public.wallets
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    left(coalesce(
      nullif(trim(NEW.raw_user_meta_data->>'display_name'), ''),
      nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(NEW.raw_user_meta_data->>'name'), ''),
      split_part(coalesce(NEW.email, ''), '@', 1)
    ), 60)
  )
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.wallets (user_id) VALUES (NEW.id) ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE FUNCTION public.spend_coin() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  remaining integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  UPDATE public.wallets w SET coins = w.coins - 1, updated_at = now()
    WHERE w.user_id = uid AND w.coins >= 1
    RETURNING w.coins INTO remaining;
  IF NOT FOUND THEN RAISE EXCEPTION 'insufficient_coins'; END IF;
  RETURN remaining;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.spend_coin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_coin() TO authenticated, service_role;

CREATE FUNCTION public.claim_daily_bonus() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  balance integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  UPDATE public.wallets w SET coins = w.coins + 5, last_daily_claim = today, updated_at = now()
    WHERE w.user_id = uid AND (w.last_daily_claim IS NULL OR w.last_daily_claim < today)
    RETURNING w.coins INTO balance;
  IF FOUND THEN RETURN jsonb_build_object('claimed', true, 'coins', balance); END IF;
  SELECT w.coins INTO balance FROM public.wallets w WHERE w.user_id = uid;
  RETURN jsonb_build_object('claimed', false, 'coins', coalesce(balance, 0));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.claim_daily_bonus() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_daily_bonus() TO authenticated, service_role;