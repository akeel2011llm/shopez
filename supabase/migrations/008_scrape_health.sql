-- Scrape health: when a source last refreshed, whether its last run looked
-- right, and a per-source whole-job timeout.
--
-- Three silent failures this closes:
--   1. GitHub's cron can be delayed or dropped, and nothing said a source had
--      not refreshed. last_success_at lets the admin page compare the age of
--      the last refresh with the interval the source is meant to follow.
--   2. A shop redesign makes the selectors match nothing, the job still
--      "completes", and the old prices quietly age. scrape_alert_* carries a
--      visible message when a run reads 0 products or far fewer than the last
--      good run.
--   3. A fixed 120s whole-job deadline stopped runs after about three category
--      pages. total_timeout_ms is a per-source override; when it is NULL the
--      worker scales the deadline with the number of listing URLs.
--
-- Nothing here touches a price. Prices still only change through
-- record_scrape_observations.

ALTER TABLE public.product_sources
  ADD COLUMN IF NOT EXISTS total_timeout_ms INTEGER
    CHECK (total_timeout_ms IS NULL OR (total_timeout_ms >= 10000 AND total_timeout_ms <= 3000000)),
  -- Last run that read products and was not marked a failure.
  ADD COLUMN IF NOT EXISTS last_success_at TIMESTAMPTZ,
  -- Last run that provably covered every listing. Only these age unseen offers.
  ADD COLUMN IF NOT EXISTS last_complete_at TIMESTAMPTZ,
  -- Products read by that complete run: the baseline for "far fewer".
  ADD COLUMN IF NOT EXISTS last_success_products INTEGER
    CHECK (last_success_products IS NULL OR last_success_products >= 0),
  ADD COLUMN IF NOT EXISTS scrape_alert_kind TEXT
    CHECK (scrape_alert_kind IS NULL OR scrape_alert_kind IN ('partial', 'empty', 'drop')),
  ADD COLUMN IF NOT EXISTS scrape_alert_message TEXT,
  ADD COLUMN IF NOT EXISTS scrape_alert_at TIMESTAMPTZ;

COMMENT ON COLUMN public.product_sources.total_timeout_ms IS
  'Whole-job deadline in ms. NULL means the worker scales it with the number of listing URLs.';
COMMENT ON COLUMN public.product_sources.last_success_at IS
  'When a run last read products from this source. Compare with scrape_frequency_hours to spot a dropped cron.';
COMMENT ON COLUMN public.product_sources.last_success_products IS
  'Products read by the last complete run. A later run far below this raises a drop alert.';

CREATE OR REPLACE FUNCTION public.record_scrape_health(
  p_job_id UUID,
  p_worker TEXT,
  p_kind TEXT,
  p_message TEXT,
  p_products INTEGER,
  p_complete BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.scraping_jobs;
BEGIN
  IF NOT public.is_privileged_server_session() THEN
    RAISE EXCEPTION 'Only the worker may record scrape health' USING ERRCODE = '42501';
  END IF;
  IF p_kind NOT IN ('ok', 'partial', 'empty', 'drop') THEN
    RAISE EXCEPTION 'Unknown health kind %', p_kind USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_job FROM public.scraping_jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Job not found' USING ERRCODE = '23503';
  END IF;
  IF v_job.locked_by IS DISTINCT FROM p_worker OR v_job.status <> 'running' THEN
    RAISE EXCEPTION 'Job is not held by this worker' USING ERRCODE = '42501';
  END IF;

  IF p_kind = 'ok' THEN
    UPDATE public.product_sources
    SET last_success_at = NOW(),
        last_complete_at = NOW(),
        last_success_products = GREATEST(p_products, 0),
        scrape_alert_kind = NULL,
        scrape_alert_message = NULL,
        scrape_alert_at = NULL
    WHERE id = v_job.source_id;
  ELSIF p_kind = 'partial' THEN
    -- Products were read and saved, so the source did refresh. The alert says
    -- it was not the whole catalogue. The complete-run baseline is untouched.
    UPDATE public.product_sources
    SET last_success_at = NOW(),
        last_complete_at = CASE WHEN p_complete THEN NOW() ELSE last_complete_at END,
        scrape_alert_kind = 'partial',
        scrape_alert_message = LEFT(p_message, 1000),
        scrape_alert_at = NOW()
    WHERE id = v_job.source_id;
  ELSE
    -- empty or drop: do NOT count it as a success. The old prices stay, and
    -- the alert stays until a healthy run clears it.
    UPDATE public.product_sources
    SET scrape_alert_kind = p_kind,
        scrape_alert_message = LEFT(p_message, 1000),
        scrape_alert_at = NOW()
    WHERE id = v_job.source_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_scrape_health(UUID, TEXT, TEXT, TEXT, INTEGER, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
