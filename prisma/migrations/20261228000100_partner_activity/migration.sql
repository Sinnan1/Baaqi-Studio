ALTER TABLE "PartnerEvent"
  ADD COLUMN environment text NOT NULL DEFAULT 'unknown'
    CHECK (environment IN ('live','sandbox','unknown')),
  ADD COLUMN estimate_pkr integer CHECK (estimate_pkr >= 0);
