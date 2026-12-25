CREATE TABLE parametres (
    id smallint PRIMARY KEY CHECK (id=1),
    nom_salle varchar(200) NOT NULL,
    chemin_logo varchar(500),
    seuil_stock_bas integer NOT NULL DEFAULT 10 CHECK (seuil_stock_bas >= 0),
    jours_alerte_orange integer NOT NULL DEFAULT 60 CHECK (jours_alerte_orange > 0),
    jours_alerte_rouge integer NOT NULL DEFAULT 30 CHECK (jours_alerte_rouge > 0),
    categories text[] NOT NULL DEFAULT ARRAY['Protéines','Créatine','Acides aminés','Énergie'],
    theme varchar(10) NOT NULL DEFAULT 'SOMBRE' CHECK (theme IN ('CLAIR','SOMBRE'))
);
INSERT INTO parametres(id,nom_salle) VALUES (1,'Anis Gym Supply');
