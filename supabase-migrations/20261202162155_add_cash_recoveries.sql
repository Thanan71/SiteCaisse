BEGIN;

CREATE TABLE IF NOT EXISTS public.vente_recuperations_especes (
  vente_id INTEGER NOT NULL REFERENCES public.ventes(id) ON DELETE CASCADE,
  artisan_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recupere_le TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (vente_id, artisan_id)
);

CREATE INDEX IF NOT EXISTS idx_vente_recuperations_especes_artisan_id
ON public.vente_recuperations_especes (artisan_id);

ALTER TABLE public.vente_recuperations_especes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.vente_recuperations_especes FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, DELETE ON TABLE public.vente_recuperations_especes TO service_role;
-- Les verrous de ligne de la fonction exigent un droit UPDATE sur une colonne.
GRANT SELECT (id, type_paiement), UPDATE (id) ON TABLE public.ventes TO service_role;
GRANT SELECT (vente_id, artisan_id), UPDATE (id) ON TABLE public.vente_articles TO service_role;

CREATE OR REPLACE FUNCTION public.set_vente_argent_recupere(
  p_vente_id INTEGER,
  p_artisan_id INTEGER,
  p_recupere BOOLEAN
) RETURNS BOOLEAN
LANGUAGE plpgsql
STRICT
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  paiement TEXT;
BEGIN
  SELECT type_paiement INTO paiement
  FROM public.ventes
  WHERE id = p_vente_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Vente introuvable';
  END IF;

  IF paiement IS DISTINCT FROM 'Espece' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'La vente doit être payée en espèces';
  END IF;

  PERFORM 1
  FROM public.vente_articles
  WHERE vente_id = p_vente_id AND artisan_id = p_artisan_id
  LIMIT 1
  FOR SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Part artisan introuvable';
  END IF;

  IF p_recupere THEN
    INSERT INTO public.vente_recuperations_especes (vente_id, artisan_id)
    VALUES (p_vente_id, p_artisan_id)
    ON CONFLICT (vente_id, artisan_id) DO NOTHING;
  ELSE
    DELETE FROM public.vente_recuperations_especes
    WHERE vente_id = p_vente_id AND artisan_id = p_artisan_id;
  END IF;

  RETURN p_recupere;
END;
$$;

REVOKE ALL ON FUNCTION public.set_vente_argent_recupere(INTEGER, INTEGER, BOOLEAN)
FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_vente_argent_recupere(INTEGER, INTEGER, BOOLEAN) TO service_role;

COMMIT;
