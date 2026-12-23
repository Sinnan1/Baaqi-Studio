-- Some existing catalogs already have this optional field from db push.
ALTER TABLE "FrameMoulding" ADD COLUMN IF NOT EXISTS "profileDepthMm" INTEGER;
