-- Bars that lie wholly in the weekend close (Friday 22:00 -> Sunday 22:00 UTC) are stale provider quotes drawn as
-- flat candles; ingestion no longer stores them (inWeekendGap in src/lib/ingest/prices.ts), this removes the old ones.
DELETE FROM "candles" c
USING (VALUES ('15min', interval '15 minutes'), ('1h', interval '1 hour'), ('4h', interval '4 hours'), ('1day', interval '1 day')) AS s(tf, step)
WHERE c."timeframe" = s.tf
  AND (c."time" AT TIME ZONE 'UTC') >= date_trunc('day', c."time" AT TIME ZONE 'UTC') - ((extract(dow FROM c."time" AT TIME ZONE 'UTC')::int + 2) % 7) * interval '1 day' + interval '22 hours'
  AND (c."time" AT TIME ZONE 'UTC') + s.step <= date_trunc('day', c."time" AT TIME ZONE 'UTC') - ((extract(dow FROM c."time" AT TIME ZONE 'UTC')::int + 2) % 7) * interval '1 day' + interval '70 hours';
