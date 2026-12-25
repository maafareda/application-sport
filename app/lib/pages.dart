part of 'main.dart';

List<Map<String,dynamic>> rows(dynamic data) => data is List ? data.whereType<Map>().map((e)=>Map<String,dynamic>.from(e)).toList() : [];
Map<String,dynamic> record(dynamic data) => data is Map ? Map<String,dynamic>.from(data) : {};

extension _WorkspacePages on _WorkspaceState {
  GymApi get api=>GymApi(server);
  Future<dynamic> fetch(String path)=>requests.putIfAbsent(path,()=>api.call(path));
  void reload()=>update(()=>requests.clear());
  String get range {
    final now=DateTime.now(), today=DateTime(now.year,now.month,now.day);
    final start=switch(period){0=>today,1=>DateTime(today.year,today.month,1),2=>DateTime(today.year,1,1),_=>today};
    return 'debut=${isoDate(start)}&fin=${isoDate(today)}';
  }
  String get endpoint=>switch(section){
    0=>'/accueil?$range',1=>'/produits',2=>'/stock',3=>'/produits',4=>'/clients',5=>'/ventes',6=>'/rapports?$range',_=>''
  };
  Future<void> edit(String title,String path,List<FieldSpec> fields,{Map<String,dynamic> initial=const {},String method='POST',bool photo=false}) async {
    final ok=await showDialog<bool>(context:uiContext,builder:(_)=>Editor(title:title,fields:fields,api:api,path:path,initial:initial,method:method,photo:photo,translate:tr,onThemeChanged:(value) async {update(()=>light=value=='CLAIR');await savePreferences();}));
    if(ok==true && mounted){reload();message(tr('Enregistré'));}
  }
  Future<void> confirmAction(String title,Future<void> Function() action) async {
    final ok=await showDialog<bool>(context:uiContext,builder:(c)=>AlertDialog(title:Text(tr(title)),
      content:Text(tr('Confirmer cette action ?')),actions:[
        TextButton(onPressed:()=>Navigator.pop(c,false),child:Text(tr('Annuler'))),
        FilledButton(onPressed:()=>Navigator.pop(c,true),child:Text(tr('Confirmer')))]));
    if(ok==true){try{await action();if(mounted){reload();message(tr('Enregistré'));}}catch(e){if(mounted)message(e.toString());}}
  }
  List<FieldSpec> productFields()=>const [
    FieldSpec('nom','Nom'),FieldSpec('marque','Marque'),FieldSpec('categorie','Catégorie'),FieldSpec('format','Format'),
    FieldSpec('gout','Goût',optional:true),FieldSpec('prix_vente_conseille','Prix conseillé (DH)',type:'money'),
    FieldSpec('seuil_stock_bas','Seuil de stock bas',type:'int')
  ];
  Map<String,String> options(List<Map<String,dynamic>> list,String label)=>{for(final r in list) r['id'].toString():r[label].toString()};
  Future<List<Map<String,dynamic>>> getRows(String path) async =>rows(await fetch(path));
  Future<void> purchase() async {
    try{
      final p=await getRows('/produits');if(!mounted)return;
      final today=isoDate(DateTime.now());
      await edit('Nouvel achat','/lots',[
        FieldSpec('produit_id','Produit',type:'select',options:options(p,'nom')),
        const FieldSpec('quantite','Quantité',type:'int'),const FieldSpec('prix_achat_unitaire','Prix achat (DH)',type:'money'),
        const FieldSpec('date_achat','Date achat',type:'date'),const FieldSpec('date_expiration','Expire le',type:'date'),
        const FieldSpec('fournisseur','Fournisseur')
      ],initial:{'date_achat':today});
    }catch(e){if(mounted)message(e.toString());}
  }
  Future<void> loss() async {
    try{
      final lots=await getRows('/stock');if(!mounted)return;
      await edit('Déclarer une perte','/pertes',[
        FieldSpec('lot_id','Lot',type:'select',options:{for(final l in lots) l['id'].toString():'#${l['id']} · ${l['produit']} · ${l['quantite_restante']}'}),
        const FieldSpec('quantite','Quantité',type:'int'),
        const FieldSpec('motif','Motif',type:'select',options:{'EXPIRE':'Expiré','ABIME':'Abîmé'}),
        const FieldSpec('date','Date',type:'date')
      ],initial:{'date':isoDate(DateTime.now())});
    }catch(e){if(mounted)message(e.toString());}
  }
  Future<void> collect(Map<String,dynamic> client) async {
    final id=uniqueId();
    await edit('Encaisser','/clients/${client['id']}/paiements',[
      const FieldSpec('montant','Montant (DH)',type:'money'),
      const FieldSpec('mode','Mode',type:'select',options:{'ESPECES':'Espèces','VIREMENT':'Virement'}),
      const FieldSpec('identifiant_unique','Référence',type:'hidden')
    ],initial:{'identifiant_unique':id});
  }
  Future<void> sale() async {
    try{
      final p=await getRows('/produits'),c=await getRows('/clients');if(!mounted)return;
      final ok=await showDialog<bool>(context:uiContext,builder:(_)=>SaleEditor(api:api,products:p.where((e)=>e['archive']!=true).toList(),clients:c,tr:tr));
      if(ok==true && mounted){reload();message(tr('Vente enregistrée'));}
    }catch(e){if(mounted)message(e.toString());}
  }
  Future<void> saleDetail(Map<String,dynamic> sale) async {
    try{
      final d=record(await api.call('/ventes/${sale['id']}'));if(!mounted)return;
      await showDialog<void>(context:uiContext,builder:(c)=>AlertDialog(title:Text('Vente #${sale['id']}'),
        content:SizedBox(width:460,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
          Text('${displayDate(d['date_vente'])} · ${d['client']??tr('Vente comptoir')}'),
          for(final l in rows(d['lignes'])) ListTile(title:Text(l['produit'].toString()),subtitle:Text('${l['quantite']} × ${dh(l['prix_vendu_unitaire'])}')),
          Text('${tr('Total')} · ${dh(d['total'])}',style:Theme.of(c).textTheme.titleLarge),
          for(final p in rows(d['paiements'])) Text('${p['type']} · ${dh(p['montant'])}')
        ]))),actions:[TextButton(onPressed:()=>download('/ventes/${sale['id']}/recu.pdf','recu-${sale['id']}.pdf'),child:Text(tr('Reçu PDF'))),if(d['statut']!='ANNULEE') TextButton(onPressed:(){Navigator.pop(c);cancelSale(d);},child:Text(tr('Annuler la vente'))),
          TextButton(onPressed:()=>Navigator.pop(c),child:Text(tr('Fermer')))]));
    }catch(e){if(mounted)message(e.toString());}
  }
  Future<void> cancelSale(Map<String,dynamic> sale) async {
    await edit('Annuler la vente','/ventes/${sale['id']}/annulation',[
      const FieldSpec('motif','Motif'),const FieldSpec('mode','Mode',type:'select',options:{'ESPECES':'Espèces','VIREMENT':'Virement'}),
      const FieldSpec('identifiant_unique','Référence',type:'hidden')
    ],initial:{'identifiant_unique':uniqueId()});
  }
  Widget pageContent(BuildContext context) {
    if(section==7)return settingsPage(context);
    final title=section==0?'Bonjour Anis':section==3?'Nouvelle vente':sections[section];
    final action=switch(section){
      0||3=>('Nouvelle vente',sale),1=>('Ajouter un produit',(){edit('Ajouter un produit','/produits',productFields(),initial:{'seuil_stock_bas':10},photo:true);}),
      2=>('Nouvel achat',purchase),4=>('Ajouter un client',(){edit('Ajouter un client','/clients',const [FieldSpec('nom','Nom'),FieldSpec('telephone','Téléphone',optional:true),FieldSpec('note','Note',optional:true)]);}),
      _=>('',(){})
    };
    return SingleChildScrollView(padding:const EdgeInsets.all(24),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Row(children:[Expanded(child:Text(tr(title),style:Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight:FontWeight.bold))),
        if(action.$1.isNotEmpty && section!=3) FilledButton.icon(onPressed:action.$2,icon:const Icon(Icons.add),label:Text(tr(action.$1)))]),
      const SizedBox(height:20),
      if(section==0||section==6) ...[
        DropdownButton<int>(value:period,items:[for(final e in ['Aujourd’hui','Ce mois','Cette année'].asMap().entries)
          DropdownMenuItem(value:e.key,child:Text(tr(e.value)))],onChanged:(v){if(v!=null)update(()=>period=v);}),
        const SizedBox(height:12)
      ],
      if(server.isEmpty) Card(child:ListTile(leading:const Icon(Icons.dns_outlined),title:Text(tr('Configurer le serveur')),
        trailing:TextButton(onPressed:()=>navigate(7),child:Text(tr('Paramètres')))))
      else FutureBuilder<dynamic>(future:fetch(endpoint),builder:(context,snapshot){
        if(snapshot.connectionState!=ConnectionState.done)return const Padding(padding:EdgeInsets.all(32),child:Center(child:CircularProgressIndicator()));
        if(snapshot.hasError) { return Card(child:ListTile(title:Text(tr('Pas de connexion : rien n’est enregistré')),subtitle:Text(snapshot.error.toString()),
          trailing:TextButton(onPressed:reload,child:Text(tr('Réessayer'))))); }
        return switch(section){
          0||6=>dashboard(record(snapshot.data)),
          1=>productList(rows(snapshot.data),context),
          2=>stockList(rows(snapshot.data)),
          3=>Card(child:ListTile(title:Text(tr('Préparer une vente')),trailing:FilledButton(onPressed:sale,child:Text(tr('Vendre'))))),
          4=>clientList(rows(snapshot.data)),
          5=>salesList(rows(snapshot.data)),
          _=>const SizedBox()
        };
      }),
      if(section==2) Padding(padding:const EdgeInsets.only(top:12),child:OutlinedButton(onPressed:loss,child:Text(tr('Déclarer une perte'))))
    ]));
  }
  Widget dashboard(Map<String,dynamic> data) {
    final metrics={'Chiffre d’affaires':'chiffre_affaires','Bénéfice sur ventes':'benefice_ventes','Encaissé':'encaisse','Reste à récupérer':'reste_a_recuperer'};
    final daily=rows(data['par_jour']),best=rows(data['par_produit']).take(5);
    final alerts=rows(data['stock']).where((r)=>r['etat']!='NORMAL' && (r['quantite_restante'] as num? ?? 0)>0).toList();
    return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      if(section==0) Card(child:ListTile(leading:Icon(Icons.notifications_active_outlined,color:Theme.of(uiContext).colorScheme.primary),
        title:Text('${alerts.length} · ${tr('Alertes à vérifier')}'),trailing:TextButton(onPressed:()=>navigate(2),child:Text(tr('Stock'))))),
      Wrap(spacing:12,runSpacing:12,children:[for(final m in metrics.entries) SizedBox(width:205,child:Card(child:Padding(padding:const EdgeInsets.all(16),
        child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(tr(m.key)),const SizedBox(height:12),
          Text(dh(data[m.value]),style:const TextStyle(fontSize:26,fontWeight:FontWeight.bold)),
          if(m.value=='reste_a_recuperer') Text(tr('Situation actuelle'))]))))]),
      const SizedBox(height:16),
      Card(child:Padding(padding:const EdgeInsets.all(20),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Text(tr('Évolution des ventes'),style:Theme.of(uiContext).textTheme.titleLarge),
        if(daily.isEmpty)Text(tr('Aucune vente sur cette période.'))
        else ...[for(final d in daily) Padding(padding:const EdgeInsets.symmetric(vertical:6),child:Row(children:[
          SizedBox(width:90,child:Text(displayDate(d['jour']))),Expanded(child:LinearProgressIndicator(
            value:(d['total'] as num).toDouble()/daily.map((e)=>(e['total'] as num).toDouble()).reduce(math.max).clamp(1,double.infinity),
            minHeight:12)),const SizedBox(width:12),Text(dh(d['total']))]))]
      ]))),
      const SizedBox(height:12),
      if(best.isNotEmpty) Card(child:Column(children:[ListTile(title:Text(tr('Top produits'))),for(final p in best) ListTile(
        title:Text(p['nom'].toString()),trailing:Text('${p['quantite']}') )])),
      if(section==0 && data['ventes']!=null) ...[const SizedBox(height:12),Text(tr('Ventes récentes'),style:Theme.of(uiContext).textTheme.titleLarge),salesList(rows(data['ventes']))],
      if(section==6) ...[Wrap(spacing:8,children:[
        FilledButton.icon(onPressed:()=>download('/rapports/export.pdf?$range','rapport.pdf'),icon:const Icon(Icons.picture_as_pdf),label:Text(tr('Exporter PDF'))),
        OutlinedButton.icon(onPressed:()=>download('/rapports/export.csv?$range','rapport.csv'),icon:const Icon(Icons.table_chart),label:Text(tr('Exporter CSV')))]),
        const SizedBox(height:12),Text('${tr('Bénéfice net')} · ${dh(data['benefice_net'])}'),Text('${tr('Coût des pertes')} · ${dh(data['cout_pertes'])}'),
        Text('${tr('Valeur du stock')} · ${dh(data['valeur_stock'])}')]
    ]);
  }
  Widget searchBar()=>Padding(padding:const EdgeInsets.only(bottom:16),child:TextField(focusNode:searchFocus,decoration:InputDecoration(
    prefixIcon:const Icon(Icons.search),hintText:tr('Rechercher')),onChanged:(v)=>update(()=>search=v.toLowerCase())));
  List<Map<String,dynamic>> filtered(List<Map<String,dynamic>> list)=>list.where((r)=>r.values.join(' ').toLowerCase().contains(search)).toList();
  Widget empty()=>Card(child:ListTile(leading:const Icon(Icons.inbox_outlined),title:Text(tr('Aucun résultat'))));
  Widget productList(List<Map<String,dynamic>> list,BuildContext context) {
    final items=filtered(list);
    return Column(children:[searchBar(),if(items.isEmpty)empty(),Wrap(spacing:12,runSpacing:12,children:[
      for(final p in items) SizedBox(width:220,child:Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        SizedBox(height:92,width:double.infinity,child:p['chemin_image']==null?Icon(Icons.inventory_2_outlined,size:56,color:Theme.of(context).colorScheme.primary):
          FutureBuilder<dynamic>(future:requests.putIfAbsent('photo-${p['id']}',()=>api.image((p['id'] as num).toInt())),
            builder:(_,s)=>s.data is Uint8List?Image.memory(s.data as Uint8List,fit:BoxFit.contain):const Icon(Icons.image_outlined))),
        const SizedBox(height:12),Text(p['nom'].toString(),style:Theme.of(context).textTheme.titleMedium),Text(p['marque'].toString()),
        Text(dh(p['prix_vente_conseille']),style:Theme.of(context).textTheme.titleLarge),
        Text('${tr('Stock')} · ${p['stock']}'),Text(p['archive']==true?tr('Archivé'):((p['stock'] as num)<=(p['seuil_stock_bas'] as num)?tr('Stock bas'):tr('Disponible'))),
        Wrap(children:[TextButton(onPressed:()=>edit('Modifier le produit','/produits/${p['id']}',productFields(),initial:p,method:'PUT',photo:true),child:Text(tr('Modifier'))),
          TextButton(onPressed:()=>confirmAction('Archiver le produit',() async {await api.call('/produits/${p['id']}/archive',method:'POST',body:{});}),child:Text(tr('Archiver')))])
      ])))),
    ])]);
  }
  Widget stateBadge(String state){final color=switch(state){'PAYEE'=>'#20764f','PARTIELLE'=>'#a86900','NON_PAYEE'||'ANNULEE'||'EXPIRE'||'MOINS_30'=>'#b73535','MOINS_60'=>'#a86900',_=>'#20764f'}; final c=Color(int.parse(color.substring(1),radix:16)+0xff000000);final label=switch(state){'PAYEE'=>'Payée','PARTIELLE'=>'Partielle','NON_PAYEE'=>'Impayée','ANNULEE'=>'Annulée','NORMAL'=>'Disponible','EXPIRE'=>'Expiré','MOINS_30'=>'Expire sous 30 jours','MOINS_60'=>'Expire sous 60 jours',_=>state};return Container(padding:const EdgeInsets.symmetric(horizontal:10,vertical:5),decoration:BoxDecoration(color:c.withValues(alpha:.16),borderRadius:BorderRadius.circular(18)),child:Text(tr(label),style:TextStyle(color:c,fontWeight:FontWeight.w600)));}
  Widget stockList(List<Map<String,dynamic>> list)=>Column(children:[searchBar(),if(filtered(list).isEmpty)empty(),
    for(final l in filtered(list)) Card(child:ListTile(leading:const Icon(Icons.inventory_2_outlined),title:Text(l['produit'].toString()),
      subtitle:Text('${tr('Expire le')} ${displayDate(l['date_expiration'])} · ${tr('Quantité')} ${l['quantite_restante']}'),
      trailing:stateBadge(l['etat'].toString())))]);
  Widget clientList(List<Map<String,dynamic>> list)=>Column(children:[searchBar(),if(filtered(list).isEmpty)empty(),
    for(final c in filtered(list)) Card(child:ListTile(leading:const Icon(Icons.person_outline),title:Text(c['nom'].toString()),
      subtitle:Text('${tr('Reste dû')} · ${dh(c['reste_du'])}'),trailing:Wrap(children:[
        TextButton(onPressed:()=>edit('Modifier le client','/clients/${c['id']}',const [FieldSpec('nom','Nom'),FieldSpec('telephone','Téléphone',optional:true),FieldSpec('note','Note',optional:true)],initial:c,method:'PUT'),child:Text(tr('Modifier'))),
        TextButton(onPressed:()=>collect(c),child:Text(tr('Encaisser'))),IconButton(tooltip:tr('Copier le rappel'),onPressed:() async {
          await Clipboard.setData(ClipboardData(text:'Bonjour ${c['nom']}, il reste ${dh(c['reste_du'])} à régler. Merci.'));
          message(tr('Rappel copié'));
        },icon:const Icon(Icons.content_copy_outlined))])))]);
  Widget salesList(List<Map<String,dynamic>> list)=>Column(children:[if(section==5)searchBar(),if(filtered(list).isEmpty)empty(),
    for(final s in filtered(list)) Card(child:ListTile(leading:const Icon(Icons.receipt_long_outlined),title:Text('#${s['id']} · ${s['client']??tr('Vente comptoir')}'),
      subtitle:Text('${displayDate(s['date_vente'])} · ${s['statut']}'),trailing:Text(dh(s['total'])),onTap:()=>saleDetail(s)))]);
  Widget settingsPage(BuildContext context)=>SingleChildScrollView(padding:const EdgeInsets.all(24),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
    Text(tr('Paramètres'),style:Theme.of(context).textTheme.headlineMedium),const SizedBox(height:20),
    SwitchListTile(title:Text(tr('Mode clair')),value:light,onChanged:(v){update(()=>light=v);savePreferences();}),
    SwitchListTile(title:const Text('العربية'),value:arabic,onChanged:(v){update(()=>arabic=v);savePreferences();}),
    if(server.isNotEmpty) FutureBuilder<dynamic>(future:fetch('/parametres'),builder:(context,snapshot){
      if(snapshot.connectionState!=ConnectionState.done)return const LinearProgressIndicator();
      if(snapshot.hasError)return Text(snapshot.error.toString());
      final settings=record(snapshot.data);
      return Card(child:ListTile(title:Text(settings['nom_salle']?.toString()??'Anis Gym Supply'),
        subtitle:Text('${tr('Stock bas')} · ${settings['seuil_stock_bas']} · ${tr('Alertes')} ${settings['jours_alerte_rouge']}/${settings['jours_alerte_orange']}'),
        trailing:TextButton(onPressed:()=>edit('Modifier les paramètres','/parametres',const [
          FieldSpec('nom_salle','Nom de la salle'),FieldSpec('seuil_stock_bas','Seuil de stock bas',type:'int'),
          FieldSpec('jours_alerte_rouge','Alerte rouge (jours)',type:'int'),FieldSpec('jours_alerte_orange','Alerte orange (jours)',type:'int'),
          FieldSpec('theme','Thème',type:'select',options:{'SOMBRE':'Sombre','CLAIR':'Clair'}),
          FieldSpec('categories','Catégories (séparées par des virgules)',type:'csv')
        ],initial:settings,method:'PUT',photo:true),child:Text(tr('Modifier')))));
    }),
    ListTile(title:Text(tr('Adresse du serveur')),subtitle:Text(server.isEmpty?'—':server),trailing:IconButton(icon:const Icon(Icons.edit_outlined),onPressed:() async {
      final input=TextEditingController(text:server);
      final value=await showDialog<String>(context:uiContext,builder:(c)=>AlertDialog(title:Text(tr('Adresse du serveur')),
        content:TextField(controller:input,decoration:const InputDecoration(hintText:'http://localhost:8080')),
        actions:[TextButton(onPressed:()=>Navigator.pop(c),child:Text(tr('Annuler'))),FilledButton(onPressed:()=>Navigator.pop(c,input.text.trim()),child:Text(tr('Enregistrer')))]));
      input.dispose();if(value!=null && mounted){update((){server=value;requests.clear();});savePreferences();}
    }))
  ]));
}
