BEGIN;

CREATE TABLE IF NOT EXISTS public.vente_notes_journalieres (
  date_vente DATE PRIMARY KEY,
  note TEXT NOT NULL CHECK (char_length(note) <= 2000)
);

ALTER TABLE public.vente_notes_journalieres ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vente_notes_journalieres FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.vente_notes_journalieres TO service_role;

COMMIT;
