-- DEVELOPMENT-ONLY SEED DATA.
-- Clearly labeled for local development & automated RLS testing only.
-- Do NOT execute against production without stripping dev fixtures.

-- 1. Admin-managed industrial scrap categories (matching src/lib/dev/sampleData.ts)
INSERT INTO public.scrap_categories (id, code, name, description, is_active)
VALUES
  (
    '11111111-1111-4111-8111-111111111101',
    'FERROUS',
    'Ferrous Metals (MS Turning / Heavy Melting)',
    'Iron, mild steel offcuts, cast iron boring and industrial HMS.',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111102',
    'NON_FERROUS',
    'Non-Ferrous Metals (Aluminium / Copper / Brass)',
    'Extrusion scrap, copper busbar offcuts, brass turnings.',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111103',
    'PLASTIC',
    'Industrial Plastic Scrap (HDPE / PP / ABS)',
    'Injection-molding runners, purgings, and regrind.',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111104',
    'IND_ELEC',
    'Industrial Electrical & Equipment Scrap',
    'Decommissioned industrial panels, cables, and machinery parts.',
    TRUE
  ),
  (
    '11111111-1111-4111-8111-111111111105',
    'PACKAGING',
    'Recoverable Industrial Packaging',
    'Baled industrial kraft cartons, pallets, and clean IBC drums.',
    TRUE
  )
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      is_active = EXCLUDED.is_active;
