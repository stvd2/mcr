ALTER TABLE ambulance_transfers
  ADD COLUMN IF NOT EXISTS decision_recorded_at_text text;

ALTER TABLE ambulance_transfers
  ADD COLUMN IF NOT EXISTS departed_at_text text;

UPDATE ambulance_transfers
SET decision_recorded_at_text = dispatched_at_text
WHERE decision_recorded_at_text IS NULL;

ALTER TABLE ambulance_transfers
  ALTER COLUMN decision_recorded_at_text SET NOT NULL;
