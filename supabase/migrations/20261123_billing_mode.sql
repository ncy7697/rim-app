-- 플랫폼 결제 모드: paid(유료) / free(무료)

ALTER TABLE public.app_billing_settings
  ADD COLUMN IF NOT EXISTS billing_mode text NOT NULL DEFAULT 'paid';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'app_billing_settings_billing_mode_check'
  ) THEN
    ALTER TABLE public.app_billing_settings
      ADD CONSTRAINT app_billing_settings_billing_mode_check
      CHECK (billing_mode IN ('paid', 'free'));
  END IF;
END $$;

UPDATE public.app_billing_settings
SET billing_mode = COALESCE(NULLIF(billing_mode, ''), 'paid')
WHERE id = 1;

DROP FUNCTION IF EXISTS public.get_billing_settings();
CREATE OR REPLACE FUNCTION public.get_billing_settings()
RETURNS TABLE (
  bank_name text,
  account_number text,
  account_holder text,
  monthly_fee numeric,
  notice text,
  billing_mode text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    s.bank_name,
    s.account_number,
    s.account_holder,
    s.monthly_fee,
    s.notice,
    COALESCE(s.billing_mode, 'paid')
  FROM public.app_billing_settings s
  WHERE s.id = 1;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_update_billing_settings(uuid, text, text, text, numeric, text);
DROP FUNCTION IF EXISTS public.admin_update_billing_settings(uuid, text, text, text, numeric, text, text);
CREATE OR REPLACE FUNCTION public.admin_update_billing_settings(
  p_actor_id uuid,
  p_bank_name text,
  p_account_number text,
  p_account_holder text,
  p_monthly_fee numeric,
  p_notice text,
  p_billing_mode text DEFAULT 'paid'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mode text := CASE
    WHEN lower(COALESCE(p_billing_mode, 'paid')) = 'free' THEN 'free'
    ELSE 'paid'
  END;
BEGIN
  PERFORM public.require_platform_admin(p_actor_id);
  INSERT INTO public.app_billing_settings (
    id, bank_name, account_number, account_holder, monthly_fee, notice, billing_mode
  )
  VALUES (
    1,
    btrim(COALESCE(p_bank_name, '')),
    btrim(COALESCE(p_account_number, '')),
    btrim(COALESCE(p_account_holder, '')),
    COALESCE(p_monthly_fee, 5000),
    p_notice,
    v_mode
  )
  ON CONFLICT (id) DO UPDATE SET
    bank_name = excluded.bank_name,
    account_number = excluded.account_number,
    account_holder = excluded.account_holder,
    monthly_fee = excluded.monthly_fee,
    notice = excluded.notice,
    billing_mode = excluded.billing_mode;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_club_access(p_club_id text)
RETURNS TABLE (
  access_until timestamptz,
  is_active boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mode text;
BEGIN
  SELECT COALESCE(s.billing_mode, 'paid') INTO v_mode
  FROM public.app_billing_settings s
  WHERE s.id = 1;

  IF v_mode = 'free' THEN
    RETURN QUERY
    SELECT c.access_until, true
    FROM public.clubs c
    WHERE c.id::text = p_club_id
    LIMIT 1;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.access_until,
    public.club_access_active(c.access_until)
  FROM public.clubs c
  WHERE c.id::text = p_club_id
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_club_payment(
  p_user_id uuid,
  p_club_id text,
  p_depositor_name text,
  p_amount numeric,
  p_memo text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_name text;
  v_mode text;
BEGIN
  SELECT COALESCE(s.billing_mode, 'paid') INTO v_mode
  FROM public.app_billing_settings s
  WHERE s.id = 1;
  IF v_mode = 'free' THEN
    RAISE EXCEPTION '현재 무료 이용 모드입니다. 입금 확인 요청이 필요하지 않습니다.';
  END IF;

  IF p_depositor_name IS NULL OR btrim(p_depositor_name) = '' THEN
    RAISE EXCEPTION '입금자명을 입력해 주세요.';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION '입금 금액을 확인해 주세요.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.club_members cm
    WHERE cm.club_id::text = p_club_id
      AND cm.user_id = p_user_id
      AND cm.role IN ('owner', 'leader', 'admin')
      AND (cm.status IS NULL OR cm.status = 'approved')
  ) THEN
    RAISE EXCEPTION '감독 또는 코치만 입금 확인을 요청할 수 있습니다.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.club_billing_requests r
    WHERE r.club_id::text = p_club_id AND r.status = 'pending'
  ) THEN
    RAISE EXCEPTION '이미 확인 대기 중인 입금 요청이 있습니다.';
  END IF;

  INSERT INTO public.club_billing_requests (club_id, user_id, depositor_name, amount, memo, status)
  SELECT c.id::text, p_user_id, btrim(p_depositor_name), p_amount, NULLIF(btrim(COALESCE(p_memo, '')), ''), 'pending'
  FROM public.clubs c
  WHERE c.id::text = p_club_id
  RETURNING id INTO v_id;

  SELECT COALESCE(to_jsonb(c)->>'name', '동호회') INTO v_name
  FROM public.clubs c WHERE c.id::text = p_club_id;

  BEGIN
    INSERT INTO public.user_notifications (user_id, club_id, kind, title, body)
    SELECT u.id, p_club_id, 'billing',
      '입금 확인 요청',
      v_name || ' · ' || btrim(p_depositor_name) || ' · ' || trim(to_char(p_amount, '999,999,999')) || '원'
    FROM public.users u
    WHERE COALESCE(u.is_platform_admin, false) = true;
  EXCEPTION
    WHEN undefined_table THEN NULL;
    WHEN undefined_column THEN NULL;
  END;

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_billing_settings() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_billing_settings(uuid, text, text, text, numeric, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_club_access(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_club_payment(uuid, text, text, numeric, text) TO anon, authenticated;
