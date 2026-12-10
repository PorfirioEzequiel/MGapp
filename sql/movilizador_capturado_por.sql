-- Nombre seleccionado por quien captura al movilizador.
-- Campo utilizado por el formulario y el reporte de Control MGS.
-- Los registros existentes conservan NULL; no se modifica ningún dato previo.
BEGIN;

ALTER TABLE public.ciudadania
  ADD COLUMN IF NOT EXISTS capturista text;

NOTIFY pgrst, 'reload schema';

COMMIT;
