const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDatabase } = require('./database.cjs');

test('stock, vente à crédit, paiement et réouverture locale', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anis-gym-test-'));
  let db = openDatabase(dir);
  try {
    const call = (method, route, body) => db.route(method, route, body);
    assert.throws(() => call('POST','/produits',{nom:''}));
    const p = call('POST','/produits',{nom:'Whey',marque:'Test',categorie:'Protéines',format:'1 kg',prix_vente_conseille:15000,seuil_stock_bas:2});
    const c = call('POST','/clients',{nom:'Client test'});
    call('POST','/lots',{produit_id:p.id,quantite:5,prix_achat_unitaire:10000,date_achat:'2025-01-01',date_expiration:'2099-01-01',fournisseur:'Test'});
    const sale = {identifiant_unique:'vente-test',identifiant_paiement:'paiement-test',client_id:c.id,remise:0,montant_paye:10000,mode:'ESPECES',lignes:[{produit_id:p.id,quantite:2,prix_vendu_unitaire:15000}]};
    const v = call('POST','/ventes',sale);
    assert.equal(v.total,30000);
    assert.equal(call('POST','/ventes',sale).id,v.id);
    assert.equal(call('GET','/produits')[0].stock,3);
    assert.throws(() => call('POST','/ventes',{...sale,identifiant_unique:'autre',lignes:[{produit_id:p.id,quantite:10,prix_vendu_unitaire:15000}]}));
    assert.equal(call('GET','/produits')[0].stock,3);
    call('POST','/clients/'+c.id+'/paiements',{identifiant_unique:'reglement-test',montant:20000,mode:'VIREMENT'});
    assert.equal(call('GET','/clients')[0].reste_du,0);
    db.db.close(); db = openDatabase(dir);
    assert.equal(call('GET','/ventes')[0].statut,'PAYEE');
    call('POST','/ventes/'+v.id+'/annulation',{motif:'Erreur',mode:'ESPECES',identifiant_unique:'annulation-test'});
    assert.equal(call('GET','/produits')[0].stock,5);
  } finally { try { db.db.close(); } catch {} fs.rmSync(dir,{recursive:true,force:true}); }
});

test('calculs de vente, modification, annulation et suppression du stock', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'anis-gym-calculs-'));
  let db=openDatabase(dir);
  const call=(m,p,b)=>db.route(m,p,b);
  try {
    const p=call('POST','/produits',{nom:'Whey',marque:'Test',categorie:'Protéines',format:'1 kg',prix_vente_conseille:15000,seuil_stock_bas:2});
    const c=call('POST','/clients',{nom:'Client'});
    const lot={produit_id:p.id,quantite:5,prix_achat_unitaire:10000,date_achat:'2025-01-01',date_expiration:'2099-01-01',fournisseur:'Test'};
    const l=call('POST','/lots',lot);
    const sale={identifiant_unique:'sale-1',identifiant_paiement:'pay-1',client_id:c.id,remise:1250,montant_paye:10000,mode:'ESPECES',lignes:[{produit_id:p.id,quantite:2,prix_vendu_unitaire:15000}]};
    assert.deepEqual(call('POST','/ventes/apercu',sale),{total:28750,reste:18750,monnaie:0});
    const v=call('POST','/ventes',sale);
    assert.equal(v.total,28750);
    assert.equal(call('GET','/clients')[0].reste_du,18750);
    assert.equal(call('GET','/ventes')[0].cout,20000);
    assert.equal(call('GET','/accueil').benefice_ventes,8750);
    const edit={client_id:c.id,remise:500,lignes:[{produit_id:p.id,quantite:3,prix_vendu_unitaire:15000}]};
    assert.equal(call('PUT','/ventes/'+v.id,edit).total,44500);
    assert.equal(call('GET','/produits')[0].stock,2);
    assert.equal(call('GET','/clients')[0].reste_du,34500);
    assert.throws(()=>call('PUT','/ventes/'+v.id,{...edit,lignes:[{produit_id:p.id,quantite:6,prix_vendu_unitaire:15000}]}));
    assert.equal(call('GET','/produits')[0].stock,2);
    assert.equal(call('GET','/ventes/'+v.id).total,44500);
    assert.throws(()=>call('DELETE','/ventes/'+v.id));
    assert.throws(()=>call('DELETE','/clients/'+c.id));
    assert.throws(()=>call('DELETE','/lots/'+l.id));
    call('POST','/clients/'+c.id+'/paiements',{identifiant_unique:'pay-2',montant:34500,mode:'VIREMENT'});
    assert.equal(call('GET','/clients')[0].reste_du,0);
    assert.throws(()=>call('PUT','/ventes/'+v.id,{...edit,remise:40000}));
    assert.equal(call('POST','/ventes/'+v.id+'/annulation',{motif:'Erreur',identifiant_unique:'refund-1',mode:'ESPECES'}).remboursement,44500);
    assert.equal(call('GET','/produits')[0].stock,5);
    assert.equal(call('GET','/clients')[0].reste_du,0);
    assert.equal(call('GET','/accueil').chiffre_affaires,0);
    assert.throws(()=>call('POST','/ventes/'+v.id+'/annulation',{motif:'Erreur'}));
    const l2=call('POST','/lots',lot);
    call('PUT','/lots/'+l2.id,{...lot,quantite:7,prix_achat_unitaire:11000});
    assert.equal(call('GET','/produits')[0].stock,12);
    call('DELETE','/lots/'+l2.id);
    assert.equal(call('GET','/produits')[0].stock,5);
    const c2=call('POST','/clients',{nom:'Sans vente'});
    call('PUT','/clients/'+c2.id,{nom:'Modifié'});
    call('DELETE','/clients/'+c2.id);
    assert.equal(call('GET','/clients').length,1);
    db.db.close(); db=openDatabase(dir);
    assert.equal(call('GET','/ventes')[0].statut,'ANNULEE');
    call('DELETE','/ventes/'+v.id);
    assert.equal(call('GET','/ventes').length,0);
    assert.equal(call('GET','/ventes/'+v.id).statut,'ANNULEE');
    call('DELETE','/produits/'+p.id);
    assert.equal(call('GET','/produits').length,0);
    assert.equal(call('GET','/ventes/'+v.id).total,44500);
  } finally { try {db.db.close();} catch {} fs.rmSync(dir,{recursive:true,force:true}); }
});

test('lots par expiration, centimes, pertes et paiements invalides', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'anis-gym-lots-'));
  const db=openDatabase(dir), call=(m,p,b)=>db.route(m,p,b);
  try {
    const p=call('POST','/produits',{nom:'Créatine',marque:'Test',categorie:'Sport',format:'500 g',prix_vente_conseille:12999,seuil_stock_bas:1});
    const c=call('POST','/clients',{nom:'Client'});
    const lot={produit_id:p.id,quantite:2,prix_achat_unitaire:8001,date_achat:'2025-01-01',date_expiration:'2098-01-01',fournisseur:'Test'};
    const first=call('POST','/lots',lot);
    call('POST','/lots',{...lot,prix_achat_unitaire:9002,date_expiration:'2099-01-01'});
    const v=call('POST','/ventes',{identifiant_unique:'v',identifiant_paiement:'p',client_id:c.id,remise:99,montant_paye:10000,mode:'ESPECES',lignes:[{produit_id:p.id,quantite:3,prix_vendu_unitaire:12999}]});
    assert.equal(v.total,38898);
    assert.equal(v.lignes.reduce((n,l)=>n+l.quantite*l.prix_achat_unitaire,0),25004);
    assert.equal(v.lignes[0].lot_id,first.id);
    assert.equal(call('GET','/accueil').benefice_ventes,13894);
    assert.throws(()=>call('POST','/clients/'+c.id+'/paiements',{identifiant_unique:'too-much',montant:28899,mode:'ESPECES'}));
    assert.equal(call('GET','/clients')[0].reste_du,28898);
    call('POST','/pertes',{lot_id:v.lignes[1].lot_id,quantite:1,motif:'Abîmé',date:new Date().toISOString().slice(0,10)});
    assert.equal(call('GET','/produits')[0].stock,0);
    assert.throws(()=>call('POST','/pertes',{lot_id:first.id,quantite:1,motif:'Abîmé',date:'2026-01-01'}));
  } finally { db.db.close(); fs.rmSync(dir,{recursive:true,force:true}); }
});

test('création du produit avec stock initial et dates', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'anis-gym-initial-'));
  const db=openDatabase(dir), call=(m,p,b)=>db.route(m,p,b);
  try {
    const product={nom:'Créatine',marque:'Test',categorie:'Sport',format:'500 g',prix_vente_conseille:15000,seuil_stock_bas:2};
    const stock_initial={quantite:8,prix_achat_unitaire:10000,date_achat:'2025-01-01',date_expiration:'2099-01-01'};
    assert.throws(()=>call('POST','/produits',{...product,stock_initial:{...stock_initial,date_expiration:'2024-01-01'}}));
    assert.equal(call('GET','/produits').length,0);
    call('POST','/produits',{...product,stock_initial});
    assert.equal(call('GET','/produits')[0].stock,8);
    assert.equal(call('GET','/stock')[0].prix_achat_unitaire,10000);
    assert.equal(call('GET','/stock')[0].date_expiration,'2099-01-01');
  } finally { db.db.close(); fs.rmSync(dir,{recursive:true,force:true}); }
});
