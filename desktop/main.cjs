const { app, BrowserWindow, dialog } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openDatabase } = require('./database.cjs');
const { randomUUID } = require('node:crypto');

app.setName('Anis Gym Supply');
let server, database, mainWindow;
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.ico':'image/x-icon','.png':'image/png','.woff2':'font/woff2','.json':'application/json'};
const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function pdf(title, rows) {
  const win=new BrowserWindow({show:false});
  try {
    const html='<html><meta charset="utf-8"><body style="font:16px Arial;padding:32px"><h1>Anis Gym Supply</h1><h2>'+escape(title)+'</h2>'+rows.map(r=>'<p>'+escape(r)+'</p>').join('')+'</body></html>';
    await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
    return await win.webContents.printToPDF({printBackground:true});
  } finally { win.close(); }
}
async function start() {
  const dataDir=path.join(app.getPath('userData'),'donnees');
  database=openDatabase(dataDir);
  database.db.exec('CREATE TABLE IF NOT EXISTS preferences (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)');
  const webDir=path.join(__dirname,'web');
  const send=(res,status,data,type='application/json; charset=utf-8')=>{
    res.writeHead(status,{'Content-Type':type}); res.end(type.startsWith('application/json')?JSON.stringify(data):data);
  };
  server=http.createServer(async(req,res)=>{
    try {
      const url=new URL(req.url,'http://localhost'), p=url.pathname;
      if(p.startsWith('/api/')) {
        const route=p.slice(4); database.route.query=url.searchParams;
        if(route==='/local'&&req.method==='GET') return send(res,200,{local:true});
        let chunks=[],size=0;
        for await(const chunk of req) { size+=chunk.length; if(size>6*1024*1024) throw Error('Fichier trop volumineux.'); chunks.push(chunk); }
        const raw=Buffer.concat(chunks);
        if(route==='/preferences') {
          if(req.method==='POST') {
            const prefs=JSON.parse(raw.toString('utf8'));
            for(const key of ['theme','langue']) if(typeof prefs[key]==='string') database.run('INSERT OR REPLACE INTO preferences VALUES(?,?)',key,prefs[key]);
          }
          return send(res,200,Object.fromEntries(database.all('SELECT cle,valeur FROM preferences').map(r=>[r.cle,r.valeur])));
        }
        const image=route.match(/^\/produits\/(\d+)\/photo$/), logo=route==='/parametres/logo';
        if((image||logo)&&req.method==='POST') {
          const form=await new Response(raw,{headers:{'content-type':req.headers['content-type']}}).formData();
          const file=form.get('file');
          if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024) throw Error('Photo invalide, maximum 5 Mo.');
          const name=randomUUID();
          database.run('INSERT INTO image VALUES(?,?,?)',name,file.type,new Uint8Array(await file.arrayBuffer()));
          if(logo) database.run('UPDATE parametres SET chemin_logo=? WHERE id=1',name);
          else database.run('UPDATE produit SET chemin_image=? WHERE id=?',name,Number(image[1]));
          return send(res,200,{chemin_image:name});
        }
        if((image||logo)&&req.method==='GET') {
          const row=logo?database.one('SELECT chemin_logo nom FROM parametres WHERE id=1'):database.one('SELECT chemin_image nom FROM produit WHERE id=?',Number(image[1]));
          const file=row&&database.one('SELECT * FROM image WHERE nom=?',row.nom||'');
          return file?send(res,200,Buffer.from(file.contenu),file.type):send(res,404,{message:'Image absente.'});
        }
        if(route==='/sauvegarde'&&req.method==='POST') {
          const choice=await dialog.showSaveDialog(mainWindow,{defaultPath:'anis-gym-sauvegarde.sqlite',filters:[{name:'Base SQLite',extensions:['sqlite']}]});
          if(choice.canceled||!choice.filePath) return send(res,200,{annule:true});
          database.db.prepare('VACUUM INTO ?').run(choice.filePath);
          return send(res,200,{ok:true});
        }
        if(route==='/ventes/exporter'&&req.method==='POST') {
          const choice=await dialog.showSaveDialog(mainWindow,{defaultPath:'historique-ventes.csv',filters:[{name:'CSV',extensions:['csv']}]});
          if(choice.canceled||!choice.filePath) return send(res,200,{annule:true});
          const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
          const rows=[['Date','Client','Produits','Quantité','Total DH','Bénéfice DH','État']];
          for(const v of database.route('GET','/ventes')) rows.push([v.date_vente.slice(0,10),v.client||'Comptoir',v.produits,v.quantite,(v.total/100).toFixed(2),(v.statut==='ANNULEE'?0:(v.total-v.cout)/100).toFixed(2),v.statut]);
          fs.writeFileSync(choice.filePath,'\uFEFF'+rows.map(r=>r.map(cell).join(';')).join('\r\n'),'utf8');
          return send(res,200,{ok:true});
        }
        if(route==='/restauration'&&req.method==='POST') {
          const choice=await dialog.showOpenDialog(mainWindow,{properties:['openFile'],filters:[{name:'Base SQLite',extensions:['sqlite']}]});
          if(choice.canceled||!choice.filePaths[0]) return send(res,200,{annule:true});
          const confirm=await dialog.showMessageBox(mainWindow,{type:'question',buttons:['Annuler','Restaurer'],defaultId:0,cancelId:0,message:'Remplacer les données locales par cette sauvegarde ?'});
          if(confirm.response!==1) return send(res,200,{annule:true});
          const source=choice.filePaths[0];
          const check=new (require('node:sqlite').DatabaseSync)(source,{readOnly:true});
          try { check.prepare('SELECT id FROM parametres WHERE id=1').get(); } finally { check.close(); }
          send(res,200,{ok:true}); setTimeout(()=>{
            database.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); database.db.close();
            fs.copyFileSync(source,path.join(dataDir,'anis-gym.sqlite'));
            app.relaunch(); app.exit();
          },400); return;
        }
        const receipt=route.match(/^\/ventes\/(\d+)\/recu\.pdf$/);
        if(receipt||route==='/rapports/export.pdf'||route==='/rapports/export.csv') {
          const detail=receipt?database.route('GET','/ventes/'+receipt[1]):database.route('GET','/rapports');
          const rows=receipt?detail.lignes.map(l=>l.produit+' · '+l.quantite+' × '+(l.prix_vendu_unitaire/100)+' DH').concat('Total : '+detail.total/100+' DH'):
            ['Chiffre d’affaires : '+detail.chiffre_affaires/100+' DH','Bénéfice : '+detail.benefice_ventes/100+' DH','Encaissé : '+detail.encaisse/100+' DH'];
          if(route.endsWith('.csv')) return send(res,200,Buffer.from('Indicateur;Valeur\n'+rows.join('\n')),'text/csv; charset=utf-8');
          return send(res,200,await pdf(receipt?'Reçu de vente':'Rapport',rows),'application/pdf');
        }
        const body=raw.length?JSON.parse(raw.toString('utf8')):{};
        return send(res,200,database.route(req.method,route,body));
      }
      const relative=decodeURIComponent(p).replace(/^\/+/,''), file=path.resolve(webDir,relative||'index.html');
      if(!file.startsWith(path.resolve(webDir)+path.sep)) return send(res,404,{message:'Page introuvable.'});
      const target=fs.existsSync(file)&&fs.statSync(file).isFile()?file:path.join(webDir,'index.html');
      send(res,200,fs.readFileSync(target),mime[path.extname(target)]||'application/octet-stream');
    } catch(e) { send(res,400,{message:e.message||'Une erreur est survenue.'}); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  mainWindow=new BrowserWindow({width:1350,height:850,minWidth:360,minHeight:500,title:'Anis Gym Supply'});
  mainWindow.setMenu(null);
  await mainWindow.loadURL('http://127.0.0.1:'+server.address().port);
}
app.whenReady().then(start).catch(e=>{dialog.showErrorBox('Anis Gym Supply',e.message);app.quit();});
app.on('window-all-closed',()=>app.quit());
app.on('will-quit',()=>{if(server)server.close(); if(database)try{database.db.close();}catch{}});
