CREATE TABLE "PartnerAccount" (
  partner text NOT NULL,
  account_ref text NOT NULL,
  display_name varchar(120) NOT NULL,
  PRIMARY KEY (partner, account_ref)
);
