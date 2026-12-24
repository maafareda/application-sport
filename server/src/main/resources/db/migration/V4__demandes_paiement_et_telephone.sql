CREATE TABLE demande_paiement (
    identifiant_unique uuid PRIMARY KEY,
    client_id bigint NOT NULL REFERENCES client(id),
    montant bigint NOT NULL CHECK (montant > 0)
);
CREATE UNIQUE INDEX client_telephone_unique_idx ON client(telephone) WHERE telephone IS NOT NULL AND telephone <> '';
