const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function openDatabase(directory) {
  fs.mkdirSync(directory, { recursive: true });
  const db = new DatabaseSync(path.join(directory, 'anis-gym.sqlite'));
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS produit(id INTEGER PRIMARY KEY,nom TEXT NOT NULL,marque TEXT NOT NULL,categorie TEXT NOT NULL,format TEXT NOT NULL,gout TEXT,prix_vente_conseille INTEGER NOT NULL,seuil_stock_bas INTEGER NOT NULL,archive INTEGER DEFAULT 0,chemin_image TEXT);
    CREATE TABLE IF NOT EXISTS client(id INTEGER PRIMARY KEY,nom TEXT NOT NULL,telephone TEXT UNIQUE,note TEXT);
    CREATE TABLE IF NOT EXISTS lot(id INTEGER PRIMARY KEY,produit_id INTEGER REFERENCES produit(id),date_achat TEXT,date_expiration TEXT,quantite_achetee INTEGER,quantite_restante INTEGER CHECK(quantite_restante>=0),prix_achat_unitaire INTEGER,fournisseur TEXT);
    CREATE TABLE IF NOT EXISTS perte(id INTEGER PRIMARY KEY,lot_id INTEGER REFERENCES lot(id),quantite INTEGER,motif TEXT,date_perte TEXT);
    CREATE TABLE IF NOT EXISTS vente(id INTEGER PRIMARY KEY,identifiant_unique TEXT UNIQUE,date_vente TEXT,client_id INTEGER REFERENCES client(id),total INTEGER,remise INTEGER,statut TEXT);
    CREATE TABLE IF NOT EXISTS ligne_vente(id INTEGER PRIMARY KEY,vente_id INTEGER REFERENCES vente(id),lot_id INTEGER REFERENCES lot(id),quantite INTEGER,prix_vendu_unitaire INTEGER,prix_achat_unitaire INTEGER);
    CREATE TABLE IF NOT EXISTS paiement(id INTEGER PRIMARY KEY,identifiant_unique TEXT UNIQUE,vente_id INTEGER REFERENCES vente(id),date_paiement TEXT,montant INTEGER,mode TEXT,type TEXT);
    CREATE TABLE IF NOT EXISTS demande(id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS parametres(id INTEGER PRIMARY KEY,nom_salle TEXT,seuil_stock_bas INTEGER,jours_alerte_rouge INTEGER,jours_alerte_orange INTEGER,theme TEXT,categories TEXT,chemin_logo TEXT);
    INSERT OR IGNORE INTO parametres VALUES(1,'Anis Gym Supply',10,30,60,'SOMBRE','["Protéines","Créatine","Autres"]',NULL);
    CREATE TABLE IF NOT EXISTS image(nom TEXT PRIMARY KEY,type TEXT,contenu BLOB);`);
  if(!db.prepare('PRAGMA table_info(client)').all().some(c=>c.name==='archive')) db.exec('ALTER TABLE client ADD COLUMN archive INTEGER NOT NULL DEFAULT 0');
  if(!db.prepare('PRAGMA table_info(vente)').all().some(c=>c.name==='archive')) db.exec('ALTER TABLE vente ADD COLUMN archive INTEGER NOT NULL DEFAULT 0');
  const all = (sql,...args) => db.prepare(sql).all(...args);
  const one = (sql,...args) => db.prepare(sql).get(...args);
  const run = (sql,...args) => db.prepare(sql).run(...args);
  const today = () => new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Casablanca'});
  const now = () => new Date().toISOString();
  const fail = message => { throw Error(message); };
  const num = (v,min=0) => { const n=Number(v); if(v===null||v===undefined||v===''||!Number.isSafeInteger(n)||n<min) fail('Valeur numérique invalide.'); return n; };
  const text = v => { const s=String(v??'').trim(); if(!s) fail('Champ obligatoire.'); return s; };
  const transaction = fn => { db.exec('BEGIN IMMEDIATE'); try { const result=fn(); db.exec('COMMIT'); return result; } catch(e) { db.exec('ROLLBACK'); throw e; } };
  const settings = () => { const s=one('SELECT * FROM parametres WHERE id=1'); s.categories=JSON.parse(s.categories); return s; };
  const products = () => all(`SELECT p.*,coalesce((SELECT sum(quantite_restante) FROM lot WHERE produit_id=p.id AND date_expiration>?),0) stock FROM produit p WHERE p.archive=0 ORDER BY nom`,today());
  const stock = () => all(`SELECT l.*,p.nom produit,p.marque,p.chemin_image FROM lot l JOIN produit p ON p.id=l.produit_id WHERE p.archive=0 ORDER BY date_expiration,l.id`).map(l=>{
    const days=Math.ceil((new Date(l.date_expiration+'T12:00:00')-new Date(today()+'T12:00:00'))/86400000), s=settings();
    return {...l,etat:days<=0?'EXPIRE':days<s.jours_alerte_rouge?'MOINS_30':days<s.jours_alerte_orange?'MOINS_60':'NORMAL'};
  });
  // Refunds reduce the amount collected for a sale.
  const paid = id => one(`SELECT coalesce(sum(CASE WHEN type='ENCAISSEMENT' THEN montant ELSE -montant END),0) n FROM paiement WHERE vente_id=?`,id).n;
  const sales = () => all(`SELECT v.*,c.nom client,
    coalesce((SELECT sum(quantite*prix_achat_unitaire) FROM ligne_vente WHERE vente_id=v.id),0) cout,
    coalesce((SELECT sum(quantite) FROM ligne_vente WHERE vente_id=v.id),0) quantite,
    (SELECT group_concat(DISTINCT p.nom) FROM ligne_vente lv JOIN lot l ON l.id=lv.lot_id JOIN produit p ON p.id=l.produit_id WHERE lv.vente_id=v.id) produits
    FROM vente v LEFT JOIN client c ON c.id=v.client_id WHERE v.archive=0 ORDER BY date_vente DESC,v.id DESC`);
  const detail = id => {
    const v=one('SELECT v.*,c.nom client FROM vente v LEFT JOIN client c ON c.id=v.client_id WHERE v.id=?',id);
    if(!v) fail('Vente introuvable.');
    v.lignes=all('SELECT lv.*,l.produit_id,p.nom produit FROM ligne_vente lv JOIN lot l ON l.id=lv.lot_id JOIN produit p ON p.id=l.produit_id WHERE vente_id=?',id);
    v.paiements=all('SELECT * FROM paiement WHERE vente_id=?',id); return v;
  };
  const clients = () => all('SELECT * FROM client WHERE archive=0 ORDER BY nom').map(c=>{
    const ventes=sales().filter(v=>v.client_id===c.id && v.statut!=='ANNULEE');
    const total=ventes.reduce((a,v)=>a+v.total,0), amount=ventes.reduce((a,v)=>a+paid(v.id),0);
    return {...c,total_achats:total,total_paye:amount,reste_du:total-amount};
  });
  const payment = (id,amount,mode,type,uid=randomUUID()) => {
    if(!['ESPECES','VIREMENT'].includes(mode)) fail('Mode de paiement invalide.');
    run('INSERT INTO paiement(identifiant_unique,vente_id,date_paiement,montant,mode,type) VALUES(?,?,?,?,?,?)',uid,id,now(),amount,mode,type);
  };
  // Monetary values are stored in centimes to keep totals and balances exact.
  const preview = b => {
    const total=(b.lignes||[]).reduce((n,l)=>n+num(l.quantite,1)*num(l.prix_vendu_unitaire),0)-num(b.remise||0);
    if(total<0) fail('Remise supérieure au total.');
    const advance=num(b.montant_paye||0); return {total,reste:Math.max(0,total-advance),monnaie:Math.max(0,advance-total)};
  };
  // Consume batches in expiration order and retain each batch's purchase cost.
  function allocate(id,b,total) {
    let cost=0;
    for(const line of b.lignes) {
      const product=num(line.produit_id,1), price=num(line.prix_vendu_unitaire), quantity=num(line.quantite,1);
      const p=one('SELECT * FROM produit WHERE id=?',product); if(!p||p.archive) fail('Produit indisponible.');
      let left=quantity;
      for(const l of all('SELECT * FROM lot WHERE produit_id=? AND quantite_restante>0 AND date_expiration>? ORDER BY date_expiration,id',product,today())) {
        const take=Math.min(left,l.quantite_restante); if(!take) break;
        if(price<l.prix_achat_unitaire&&!b.confirmer_sous_achat) fail('Vente sous le prix d’achat à confirmer.');
        cost+=take*l.prix_achat_unitaire;
        run('UPDATE lot SET quantite_restante=quantite_restante-? WHERE id=?',take,l.id);
        run('INSERT INTO ligne_vente(vente_id,lot_id,quantite,prix_vendu_unitaire,prix_achat_unitaire) VALUES(?,?,?,?,?)',id,l.id,take,price,l.prix_achat_unitaire); left-=take;
      }
      if(left) fail('Stock insuffisant.');
    }
    if(total<cost&&!b.confirmer_sous_achat) fail('Vente sous le prix d’achat à confirmer.');
  }
  function sell(b) { return transaction(()=>{
    const uid=text(b.identifiant_unique), existing=one('SELECT id FROM vente WHERE identifiant_unique=?',uid);
    if(existing) return detail(existing.id);
    if(!b.lignes?.length) fail('Panier vide.');
    const {total,reste,monnaie}=preview(b), advance=num(b.montant_paye||0);
    if(monnaie) fail('Paiement supérieur au total.');
    if(reste && !b.client_id) fail('Un client est obligatoire pour un crédit.');
    let saleTime=now();
    if(b.date_vente) {
      const d=String(b.date_vente);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d||d>today()) fail('Date de vente invalide.');
      if(d!==today()) saleTime=d+'T12:00:00.000Z';
    }
    const id=Number(run('INSERT INTO vente(identifiant_unique,date_vente,client_id,total,remise,statut) VALUES(?,?,?,?,?,?)',uid,saleTime,b.client_id||null,total,num(b.remise||0),advance===total?'PAYEE':advance?'PARTIELLE':'NON_PAYEE').lastInsertRowid);
    allocate(id,b,total);
    if(advance) payment(id,advance,b.mode,'ENCAISSEMENT',text(b.identifiant_paiement));
    return detail(id);
  }); }
  // Restore the original stock before allocating the corrected sale.
  // The transaction rolls back if the replacement cannot be completed.
  function editSale(id,b) { return transaction(()=>{
    const v=detail(id);
    if(v.statut==='ANNULEE') fail('Vente annulée non modifiable.');
    if(!b.lignes?.length) fail('Panier vide.');
    const {total}=preview(b), amount=paid(id);
    if(amount>total) fail('Le total est inférieur au montant déjà encaissé.');
    if(total>amount&&!b.client_id) fail('Un client est obligatoire pour un crédit.');
    let date=v.date_vente;
    if(b.date_vente) {
      const d=String(b.date_vente);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d||d>today()) fail('Date de vente invalide.');
      if(d!==date.slice(0,10)) date=d+'T12:00:00.000Z';
    }
    for(const l of v.lignes) run('UPDATE lot SET quantite_restante=quantite_restante+? WHERE id=?',l.quantite,l.lot_id);
    run('DELETE FROM ligne_vente WHERE vente_id=?',id);
    allocate(id,b,total);
    run('UPDATE vente SET date_vente=?,client_id=?,total=?,remise=?,statut=? WHERE id=?',date,b.client_id||null,total,num(b.remise||0),amount===total?'PAYEE':amount?'PARTIELLE':'NON_PAYEE',id);
    return detail(id);
  }); }
  function route(method,p,b={}) {
    if(method==='GET' && p==='/produits') return products();
    if((method==='POST' && p==='/produits') || (method==='PUT' && /^\/produits\/\d+$/.test(p))) return transaction(()=>{
      const values=[text(b.nom),text(b.marque),text(b.categorie),text(b.format),b.gout||null,num(b.prix_vente_conseille),num(b.seuil_stock_bas)];
      let id=Number(p.split('/')[2]);
      if(method==='POST') id=Number(run('INSERT INTO produit(nom,marque,categorie,format,gout,prix_vente_conseille,seuil_stock_bas) VALUES(?,?,?,?,?,?,?)',...values).lastInsertRowid);
      else run('UPDATE produit SET nom=?,marque=?,categorie=?,format=?,gout=?,prix_vente_conseille=?,seuil_stock_bas=? WHERE id=?',...values,id);
      // Create the initial batch together with the product.
      if(b.stock_initial) {
        const l=b.stock_initial, q=num(l.quantite,1), cost=num(l.prix_achat_unitaire);
        const valid=d=>typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
        if(!valid(l.date_achat)||!valid(l.date_expiration)||l.date_expiration<=l.date_achat||l.date_expiration<=today()) fail('Dates d’achat ou d’expiration invalides.');
        run('INSERT INTO lot(produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur) VALUES(?,?,?,?,?,?,?)',id,l.date_achat,l.date_expiration,q,q,cost,l.fournisseur||'Non renseigné');
      }
      return one('SELECT * FROM produit WHERE id=?',id);
    });
    let match=p.match(/^\/produits\/(\d+)\/archive$/);
    if(method==='POST'&&match) { run('UPDATE produit SET archive=1 WHERE id=?',Number(match[1])); return {ok:true}; }
    match=p.match(/^\/produits\/(\d+)$/);
    if(method==='DELETE'&&match) {
      if(!one('SELECT id FROM produit WHERE id=?',Number(match[1]))) fail('Produit introuvable.');
      run('UPDATE produit SET archive=1 WHERE id=?',Number(match[1])); return {ok:true};
    }
    match=p.match(/^\/lots\/(\d+)$/);
    if(match && ['PUT','DELETE'].includes(method)) return transaction(()=>{
      const id=Number(match[1]), l=one('SELECT * FROM lot WHERE id=?',id);
      if(!l) fail('Lot introuvable.');
      const used=l.quantite_achetee-l.quantite_restante;
      if(method==='DELETE') {
        if(used || one('SELECT id FROM ligne_vente WHERE lot_id=? LIMIT 1',id) || one('SELECT id FROM perte WHERE lot_id=? LIMIT 1',id)) fail('Lot utilisé dans un historique. Déclarez une perte pour retirer le stock restant.');
        run('DELETE FROM lot WHERE id=?',id); return {ok:true};
      }
      const q=num(b.quantite,1), cost=num(b.prix_achat_unitaire);
      if(q<used) fail('Quantité inférieure aux unités déjà utilisées.');
      if(used && (Number(b.produit_id)!==l.produit_id || cost!==l.prix_achat_unitaire)) fail('Produit et prix d’achat non modifiables après utilisation.');
      if(text(b.date_expiration)<=text(b.date_achat)) fail('Expiration invalide.');
      run('UPDATE lot SET produit_id=?,date_achat=?,date_expiration=?,quantite_achetee=?,quantite_restante=?,prix_achat_unitaire=?,fournisseur=? WHERE id=?',num(b.produit_id,1),b.date_achat,b.date_expiration,q,q-used,cost,text(b.fournisseur),id);
      return one('SELECT * FROM lot WHERE id=?',id);
    });
    if(method==='GET'&&p==='/stock') return stock();
    if(method==='POST'&&p==='/lots') {
      const q=num(b.quantite,1); if(text(b.date_expiration)<=text(b.date_achat)) fail('Expiration invalide.');
      const id=Number(run('INSERT INTO lot(produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur) VALUES(?,?,?,?,?,?,?)',num(b.produit_id,1),b.date_achat,b.date_expiration,q,q,num(b.prix_achat_unitaire),text(b.fournisseur)).lastInsertRowid);
      return one('SELECT * FROM lot WHERE id=?',id);
    }
    if(method==='POST'&&p==='/lots/apercu') { const price=one('SELECT prix_vente_conseille n FROM produit WHERE id=?',num(b.produit_id,1))?.n; const q=num(b.quantite,1), c=num(b.prix_achat_unitaire); return {cout_total:q*c,marge_prevue:q*(price-c)}; }
    if(method==='POST'&&p==='/pertes') return transaction(()=>{
      const id=num(b.lot_id,1), q=num(b.quantite,1), l=one('SELECT * FROM lot WHERE id=?',id);
      if(!l||q>l.quantite_restante) fail('Quantité supérieure au stock.');
      run('UPDATE lot SET quantite_restante=quantite_restante-? WHERE id=?',q,id);
      const r=run('INSERT INTO perte(lot_id,quantite,motif,date_perte) VALUES(?,?,?,?)',id,q,text(b.motif),text(b.date));
      return {id:Number(r.lastInsertRowid)};
    });
    if(method==='GET'&&p==='/clients') return clients();
    if((method==='POST'&&p==='/clients')||(method==='PUT'&&/^\/clients\/\d+$/.test(p))) {
      const v=[text(b.nom),b.telephone||null,b.note||null]; let id=Number(p.split('/')[2]);
      if(method==='POST') id=Number(run('INSERT INTO client(nom,telephone,note) VALUES(?,?,?)',...v).lastInsertRowid);
      else run('UPDATE client SET nom=?,telephone=?,note=? WHERE id=?',...v,id);
      return one('SELECT * FROM client WHERE id=?',id);
    }
    match=p.match(/^\/clients\/(\d+)$/);
    if(method==='DELETE'&&match) return transaction(()=>{
      const id=Number(match[1]);
      if(!one('SELECT id FROM client WHERE id=?',id)) fail('Client introuvable.');
      const c=clients().find(c=>c.id===id);
      if(c && c.reste_du>0) fail('Ce client a un crédit à régler avant suppression.');
      if(one('SELECT id FROM vente WHERE client_id=? LIMIT 1',id)) run('UPDATE client SET archive=1 WHERE id=?',id);
      else run('DELETE FROM client WHERE id=?',id);
      return {ok:true};
    });
    match=p.match(/^\/clients\/(\d+)\/paiements$/);
    if(method==='POST'&&match) return transaction(()=>{
      const uid=text(b.identifiant_unique); if(one('SELECT id FROM demande WHERE id=?',uid)) return {deja_enregistre:true};
      let remaining=num(b.montant,1); const amount=remaining;
      const rows=all("SELECT * FROM vente WHERE client_id=? AND statut IN ('NON_PAYEE','PARTIELLE') ORDER BY date_vente,id",Number(match[1]));
      for(const v of rows) { const before=paid(v.id), take=Math.min(remaining,v.total-before); if(take>0) { payment(v.id,take,b.mode,'ENCAISSEMENT'); remaining-=take; run('UPDATE vente SET statut=? WHERE id=?',before+take===v.total?'PAYEE':'PARTIELLE',v.id); } if(!remaining) break; }
      if(remaining) fail('Montant supérieur au reste dû.');
      run('INSERT INTO demande VALUES(?)',uid); return {montant:amount};
    });
    if(method==='GET'&&p==='/ventes') return sales();
    if(method==='POST'&&p==='/ventes') return sell(b);
    if(method==='POST'&&p==='/ventes/apercu') return preview(b);
    match=p.match(/^\/ventes\/(\d+)$/); if(method==='GET'&&match) return detail(Number(match[1]));
    if(method==='DELETE'&&match) {
      const v=detail(Number(match[1]));
      if(v.statut!=='ANNULEE') fail('Annulez la vente avant de la retirer de l’historique.');
      run('UPDATE vente SET archive=1 WHERE id=?',v.id); return {ok:true};
    }
    if(method==='PUT'&&match) return editSale(Number(match[1]),b);
    match=p.match(/^\/ventes\/(\d+)\/annulation$/);
    if(method==='POST'&&match) return transaction(()=>{
      const id=Number(match[1]), v=detail(id); text(b.motif); if(v.statut==='ANNULEE') fail('Vente déjà annulée.');
      for(const l of v.lignes) run('UPDATE lot SET quantite_restante=quantite_restante+? WHERE id=?',l.quantite,l.lot_id);
      const amount=paid(id); if(amount) payment(id,amount,b.mode||'ESPECES','REMBOURSEMENT',text(b.identifiant_unique));
      run("UPDATE vente SET statut='ANNULEE' WHERE id=?",id); return {remboursement:amount};
    });
    if(method==='GET'&&p==='/parametres') return settings();
    if(method==='PUT'&&p==='/parametres') {
      const s={...settings(),...b}; if(num(s.jours_alerte_rouge,1)>=num(s.jours_alerte_orange,1)) fail('Délais d’alerte invalides.');
      run('UPDATE parametres SET nom_salle=?,seuil_stock_bas=?,jours_alerte_rouge=?,jours_alerte_orange=?,theme=?,categories=? WHERE id=1',text(s.nom_salle),num(s.seuil_stock_bas),s.jours_alerte_rouge,s.jours_alerte_orange,text(s.theme),JSON.stringify(s.categories)); return settings();
    }
    if(method==='GET'&&(p==='/accueil'||p==='/rapports')) {
      const q=route.query, start=q.get('debut')||today(), end=q.get('fin')||today();
      const inPeriod=s=>s.slice(0,10)>=start&&s.slice(0,10)<=end;
      const v=sales().filter(x=>x.statut!=='ANNULEE'&&inPeriod(x.date_vente));
      const revenue=v.reduce((a,x)=>a+x.total,0), cost=v.reduce((a,x)=>a+detail(x.id).lignes.reduce((n,l)=>n+l.quantite*l.prix_achat_unitaire,0),0);
      const daily={}; for(const x of v) {const d=x.date_vente.slice(0,10); daily[d]=(daily[d]||0)+x.total;}
      const encaisse=all('SELECT * FROM paiement').filter(x=>inPeriod(x.date_paiement)).reduce((a,x)=>a+(x.type==='ENCAISSEMENT'?x.montant:-x.montant),0);
      const losses=all('SELECT p.*,l.prix_achat_unitaire FROM perte p JOIN lot l ON l.id=p.lot_id').filter(x=>inPeriod(x.date_perte)).reduce((a,x)=>a+x.quantite*x.prix_achat_unitaire,0);
      return {nombre_ventes:v.length,chiffre_affaires:revenue,benefice_ventes:revenue-cost,benefice_net:revenue-cost-losses,cout_pertes:losses,encaisse,
        reste_a_recuperer:clients().reduce((a,c)=>a+c.reste_du,0),valeur_stock:one('SELECT coalesce(sum(l.quantite_restante*l.prix_achat_unitaire),0) n FROM lot l JOIN produit p ON p.id=l.produit_id WHERE p.archive=0').n,
        par_jour:Object.entries(daily).sort().map(([jour,total])=>({jour,total})),par_produit:[],produits:products(),stock:stock(),clients:clients(),ventes:sales().slice(0,5)};
    }
    fail('Élément introuvable.');
  }
  route.query=new URLSearchParams();
  return {db,route,all,one,run};
}
module.exports={openDatabase};
