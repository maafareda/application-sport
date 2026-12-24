-- Données fictives, chargées uniquement avec le profil demo.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM produit) OR EXISTS (SELECT 1 FROM client)
       OR EXISTS (SELECT 1 FROM lot) OR EXISTS (SELECT 1 FROM vente)
       OR EXISTS (SELECT 1 FROM paiement) OR EXISTS (SELECT 1 FROM perte)
       OR EXISTS (SELECT 1 FROM ligne_vente) THEN
        RAISE EXCEPTION 'Le profil demo exige une base vide pour son premier chargement';
    END IF;
END $$;
INSERT INTO produit (id, nom, marque, categorie, format, gout, prix_vente_conseille, seuil_stock_bas) VALUES
 (1,'Whey Gold Standard','Optimum Nutrition','Protéines','2 kg','Chocolat',85000,10),
 (2,'Créatine Monohydrate','Applied Nutrition','Créatine','250 g','Nature',35000,10),
 (3,'BCAA 2:1:1','Scitec Nutrition','Acides aminés','300 g','Citron',42000,8),
 (4,'Pre-Workout','MyProtein','Énergie','300 g','Fruits',48000,5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO client (id, nom, telephone, note) VALUES
 (1,'Mohamed El Amine','0600000001','Client de démonstration'),
 (2,'Youssef Alaoui','0600000002',NULL),
 (3,'Sara Benali','0600000003',NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO lot (id,produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur) VALUES
 (1,1,CURRENT_DATE-60,CURRENT_DATE+300,30,26,60000,'Fournisseur A'),
 (2,1,CURRENT_DATE-20,CURRENT_DATE+450,12,12,62000,'Fournisseur A'),
 (3,2,CURRENT_DATE-50,CURRENT_DATE+180,15,14,24000,'Fournisseur B'),
 (4,3,CURRENT_DATE-100,CURRENT_DATE+24,20,19,29000,'Fournisseur B'),
 (5,4,CURRENT_DATE-30,CURRENT_DATE+240,8,8,32000,'Fournisseur C'),
 (6,4,CURRENT_DATE-15,CURRENT_DATE+360,6,6,33000,'Fournisseur C')
ON CONFLICT (id) DO NOTHING;

INSERT INTO vente (id,identifiant_unique,date_vente,client_id,total,remise,statut) VALUES
 (1,'00000000-0000-4000-8000-000000000001',now()-interval '4 days',1,85000,0,'PAYEE'),
 (2,'00000000-0000-4000-8000-000000000002',now()-interval '3 days',2,35000,0,'PARTIELLE'),
 (3,'00000000-0000-4000-8000-000000000003',now()-interval '2 days',3,42000,0,'NON_PAYEE'),
 (4,'00000000-0000-4000-8000-000000000004',now()-interval '1 day',1,170000,0,'PARTIELLE'),
 (5,'00000000-0000-4000-8000-000000000005',now(),NULL,85000,0,'PAYEE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO ligne_vente (id,vente_id,lot_id,quantite,prix_vendu_unitaire,prix_achat_unitaire) VALUES
 (1,1,1,1,85000,60000),(2,2,3,1,35000,24000),(3,3,4,1,42000,29000),
 (4,4,1,2,85000,60000),(5,5,1,1,85000,60000)
ON CONFLICT (id) DO NOTHING;

INSERT INTO paiement (id,identifiant_unique,vente_id,date_paiement,montant,mode,type) VALUES
 (1,'10000000-0000-4000-8000-000000000001',1,now()-interval '4 days',85000,'ESPECES','ENCAISSEMENT'),
 (2,'10000000-0000-4000-8000-000000000002',2,now()-interval '3 days',10000,'ESPECES','ENCAISSEMENT'),
 (3,'10000000-0000-4000-8000-000000000003',4,now()-interval '1 day',100000,'VIREMENT','ENCAISSEMENT'),
 (4,'10000000-0000-4000-8000-000000000004',5,now(),85000,'ESPECES','ENCAISSEMENT')
ON CONFLICT (id) DO NOTHING;

-- Les identifiants explicites de démonstration laissent les séquences disponibles.
SELECT setval(pg_get_serial_sequence('produit','id'), (SELECT max(id) FROM produit));
SELECT setval(pg_get_serial_sequence('client','id'), (SELECT max(id) FROM client));
SELECT setval(pg_get_serial_sequence('lot','id'), (SELECT max(id) FROM lot));
SELECT setval(pg_get_serial_sequence('vente','id'), (SELECT max(id) FROM vente));
SELECT setval(pg_get_serial_sequence('ligne_vente','id'), (SELECT max(id) FROM ligne_vente));
SELECT setval(pg_get_serial_sequence('paiement','id'), (SELECT max(id) FROM paiement));
