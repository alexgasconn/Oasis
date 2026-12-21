-- Keep existing general ratings and allow independent, optional criteria.
ALTER TABLE public.ratings
  ALTER COLUMN rating DROP NOT NULL,
  ADD COLUMN temperature_rating smallint CHECK (temperature_rating BETWEEN 1 AND 5),
  ADD COLUMN taste_rating smallint CHECK (taste_rating BETWEEN 1 AND 5),
  ADD COLUMN flow_rating smallint CHECK (flow_rating BETWEEN 1 AND 5),
  ADD CONSTRAINT ratings_at_least_one_score CHECK (
    rating IS NOT NULL OR temperature_rating IS NOT NULL OR
    taste_rating IS NOT NULL OR flow_rating IS NOT NULL
  ),
  ADD CONSTRAINT ratings_name_length CHECK (char_length(name) <= 80),
  ADD CONSTRAINT ratings_comment_length CHECK (char_length(comment) <= 500),
  ADD CONSTRAINT ratings_fountain_id_length CHECK (char_length(fountain_id) BETWEEN 1 AND 100);

CREATE OR REPLACE VIEW public.fountain_rating_aggregates AS
SELECT fountain_id,
  COUNT(*)::int AS rating_count,
  ROUND(AVG(rating)::numeric, 2) AS rating_avg,
  COUNT(rating)::int AS general_count,
  ROUND(AVG(temperature_rating)::numeric, 2) AS temperature_avg,
  COUNT(temperature_rating)::int AS temperature_count,
  ROUND(AVG(taste_rating)::numeric, 2) AS taste_avg,
  COUNT(taste_rating)::int AS taste_count,
  ROUND(AVG(flow_rating)::numeric, 2) AS flow_avg,
  COUNT(flow_rating)::int AS flow_count
FROM public.ratings
GROUP BY fountain_id;

DROP POLICY IF EXISTS "ratings_insert_authenticated" ON public.ratings;
CREATE POLICY "ratings_insert_public"
  ON public.ratings FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NULL AND metadata IS NULL);

REVOKE INSERT ON public.ratings FROM anon, authenticated;
GRANT INSERT (fountain_id, name, rating, temperature_rating, taste_rating, flow_rating, comment, lat, lng)
  ON public.ratings TO anon, authenticated;
GRANT SELECT ON public.ratings, public.fountain_rating_aggregates TO anon, authenticated;
