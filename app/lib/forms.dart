part of 'main.dart';

String moneyInput(dynamic value) {
  final n=value is num?value.round():int.tryParse(value.toString())??0;
  return '${n~/100},${(n.abs()%100).toString().padLeft(2,'0')}';
}
class FieldSpec {
  const FieldSpec(this.key,this.label,{this.type='text',this.optional=false,this.options=const {}});
  final String key,label,type;
  final bool optional;
  final Map<String,String> options;
}
class Editor extends StatefulWidget {
  const Editor({super.key,required this.title,required this.fields,required this.api,required this.path,
    this.initial=const {},this.method='POST',this.photo=false,this.translate,this.onThemeChanged});
  final String title,path,method;
  final List<FieldSpec> fields;
  final Map<String,dynamic> initial;
  final GymApi api;
  final bool photo;
  final String Function(String)? translate;
  final Future<void> Function(String value)? onThemeChanged;
  @override State<Editor> createState()=>_EditorState();
}
class _EditorState extends State<Editor> {
  final values=<String,String>{};
  String? photo,error;
  bool busy=false;
  String tr(String s)=>widget.translate?.call(s)??s;
  @override void initState(){
    super.initState();
    for(final f in widget.fields){
      final v=widget.initial[f.key];
      values[f.key]=v==null?'':f.type=='money'?moneyInput(v):f.type=='csv'&&v is List?v.join(', '):v.toString();
    }
  }
  Future<void> save() async {
    if(busy)return;
    final body=<String,dynamic>{};
    try {
      for(final f in widget.fields){
        final v=values[f.key]?.trim()??'';
        if(v.isEmpty){if(!f.optional) throw ApiException('${tr(f.label)} · obligatoire');continue;}
        body[f.key]=switch(f.type){'money'=>cents(v),'int'=>int.parse(v),'select'=>int.tryParse(v)??v,'csv'=>v.split(',').map((e)=>e.trim()).where((e)=>e.isNotEmpty).toList(),_=>v};
      }
    } catch(e){setState(()=>error=e.toString());return;}
    setState((){busy=true;error=null;});
    try {
      final result=await widget.api.call(widget.path,method:widget.method,body:body);
      if(widget.path=='/parametres' && body['theme']!=null && widget.onThemeChanged!=null){await widget.onThemeChanged!(body['theme'].toString());}
      if(photo!=null && (widget.path=='/produits' || widget.path.startsWith('/produits/')) && result is Map && result['id']!=null) {
        await widget.api.upload((result['id'] as num).toInt(),photo!);
      }
      if(photo!=null && widget.path=='/parametres') await widget.api.uploadLogo(photo!);
      if(mounted) Navigator.pop(context,true);
    } catch(e){if(mounted)setState((){error=e.toString();busy=false;});}
  }
  @override Widget build(BuildContext context)=>AlertDialog(
    title:Text(tr(widget.title)),
    content:SizedBox(width:440,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
      for(final f in widget.fields) Padding(padding:const EdgeInsets.only(bottom:12),child:
        f.type=='hidden' ? const SizedBox.shrink() : f.type=='select' ? DropdownButtonFormField<String>(
          initialValue:values[f.key]!.isEmpty?null:values[f.key],
          decoration:InputDecoration(labelText:tr(f.label)),
          items:[if(f.optional) const DropdownMenuItem<String>(value:'',child:Text('—')),
            for(final e in f.options.entries) DropdownMenuItem(value:e.key,child:Text(e.value))],
          onChanged:busy?null:(v)=>values[f.key]=v??'',
        ) : TextFormField(initialValue:values[f.key],enabled:!busy,
          keyboardType: f.type=='int'||f.type=='money'?const TextInputType.numberWithOptions(decimal:true):TextInputType.text,
          decoration:InputDecoration(labelText:tr(f.label),hintText:f.type=='date'?'aaaa-mm-jj':null),
          onChanged:(v)=>values[f.key]=v)),
      if(widget.photo) ...[
        OutlinedButton.icon(onPressed:busy?null:() async {
          final p=await choosePhoto();if(p!=null && mounted)setState(()=>photo=p);
        },icon:const Icon(Icons.photo_library_outlined),label:Text(tr('Choisir une photo'))),
        if(photo!=null) ...[const SizedBox(height:8),Image.file(File(photo!),height:100,fit:BoxFit.contain,errorBuilder:(_,_,_)=>const SizedBox())],
      ],
      if(error!=null) Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
    ]))),
    actions:[TextButton(onPressed:busy?null:()=>Navigator.pop(context),child:Text(tr('Annuler'))),
      FilledButton(onPressed:busy?null:save,child:busy?const SizedBox(width:18,height:18,child:CircularProgressIndicator(strokeWidth:2)):Text(tr('Enregistrer')))],
  );
}

class SaleEditor extends StatefulWidget {
  const SaleEditor({super.key,required this.api,required this.products,required this.clients,required this.tr});
  final GymApi api;
  final List<Map<String,dynamic>> products,clients;
  final String Function(String) tr;
  @override State<SaleEditor> createState()=>_SaleEditorState();
}
class _SaleEditorState extends State<SaleEditor> {
  final requestId=uniqueId(),paymentId=uniqueId();
  final lines=<Map<String,String>>[];
  final photos=<int,Future<Uint8List?>>{};
  final remise=TextEditingController(text:'0'),avance=TextEditingController(text:'0');
  final amountFocus=FocusNode();
  String client='',mode='ESPECES';
  bool confirm=false,busy=false;
  String? error;
  Map<String,dynamic>? preview;
  Timer? debounce;
  int revision=0;
  @override void initState(){super.initState();lines.add({'produit_id':'','quantite':'1','prix_vendu_unitaire':'0'});}
  @override void dispose(){debounce?.cancel();remise.dispose();avance.dispose();amountFocus.dispose();super.dispose();}
  Map<String,dynamic> body(){
    return {'identifiant_unique':requestId,'identifiant_paiement':paymentId,
      if(client.isNotEmpty)'client_id':int.parse(client),
      'remise':cents(remise.text),'montant_paye':cents(avance.text),'mode':mode,'confirmer_sous_achat':confirm,
      'lignes':[for(final l in lines) {'produit_id':int.parse(l['produit_id']!),'quantite':int.parse(l['quantite']!),
        'prix_vendu_unitaire':cents(l['prix_vendu_unitaire']!)}]};
  }
  void changed(){
    final rev=++revision;
    debounce?.cancel();
    debounce=Timer(const Duration(milliseconds:350),() async {
      try{
        final data=await widget.api.call('/ventes/apercu',method:'POST',body:body());
        if(mounted && rev==revision)setState((){preview=Map<String,dynamic>.from(data as Map);error=null;});
      }catch(_){if(mounted && rev==revision)setState(()=>preview=null);}
    });
  }
  void addProduct(Map<String,dynamic> product) {
    final id=product['id'].toString();
    final existing=lines.indexWhere((line)=>line['produit_id']==id);
    setState(() {
      if(existing>=0) {
        final quantity=int.tryParse(lines[existing]['quantite']??'1')??1;
        lines[existing]['quantite']='${quantity+1}';
      } else {
        lines.add({'produit_id':id,'quantite':'1','prix_vendu_unitaire':moneyInput(product['prix_vente_conseille'])});
      }
    });
    changed();
  }
  Future<void> save() async {
    if(busy)return;
    try{
      final data=body();
      setState((){busy=true;error=null;});
      await widget.api.call('/ventes',method:'POST',body:data);
      if(mounted)Navigator.pop(context,true);
    }catch(e){if(mounted)setState((){busy=false;error=e.toString();});}
  }
  @override Widget build(BuildContext context)=>AlertDialog(
    title:Text(widget.tr('Nouvelle vente')),
    content:SizedBox(width:680,child:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
      DropdownButtonFormField<String>(initialValue:client,decoration:InputDecoration(labelText:widget.tr('Client')),
        items:[DropdownMenuItem(value:'',child:Text(widget.tr('Vente comptoir'))),for(final c in widget.clients) DropdownMenuItem(value:c['id'].toString(),child:Text(c['nom'].toString()))],
        onChanged:(v)=>setState(()=>client=v??'')),
      const SizedBox(height:12),
      Align(alignment:AlignmentDirectional.centerStart,child:Text(widget.tr('Produits'),style:Theme.of(context).textTheme.titleMedium)),
      const SizedBox(height:8),
      SizedBox(height:158,child:ListView(scrollDirection:Axis.horizontal,children:[
        for(final product in widget.products) Padding(padding:const EdgeInsetsDirectional.only(end:8),child:SizedBox(width:142,child:InkWell(
          borderRadius:BorderRadius.circular(12),onTap:()=>addProduct(product),child:Card(child:Padding(padding:const EdgeInsets.all(8),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
            Expanded(child:Center(child:FutureBuilder<Uint8List?>(
              future:photos.putIfAbsent((product['id'] as num).toInt(),()=>widget.api.image((product['id'] as num).toInt())),
              builder:(_,snapshot)=>snapshot.data==null?Icon(Icons.inventory_2_outlined,size:38,color:Theme.of(context).colorScheme.primary):Image.memory(snapshot.data!,fit:BoxFit.contain)))),
            Text(product['nom'].toString(),maxLines:1,overflow:TextOverflow.ellipsis),
            Text(dh(product['prix_vente_conseille']),style:Theme.of(context).textTheme.labelLarge)
          ]))))))
      ])),
      const SizedBox(height:12),
      for(var i=0;i<lines.length;i++) Padding(key:ValueKey(i),padding:const EdgeInsets.only(bottom:12),child:Column(children:[
        DropdownButtonFormField<String>(initialValue:lines[i]['produit_id']!.isEmpty?null:lines[i]['produit_id'],
          decoration:InputDecoration(labelText:widget.tr('Produits')),
          items:[for(final p in widget.products) DropdownMenuItem(value:p['id'].toString(),child:Text(p['nom'].toString()))],
          onChanged:(v){if(v==null)return;final p=widget.products.firstWhere((p)=>p['id'].toString()==v);
            setState((){lines[i]['produit_id']=v;lines[i]['prix_vendu_unitaire']=moneyInput(p['prix_vente_conseille']);});changed();}),
        Row(children:[
          Expanded(child:TextFormField(initialValue:lines[i]['quantite'],keyboardType:TextInputType.number,
            decoration:InputDecoration(labelText:widget.tr('Quantité')),onChanged:(v){lines[i]['quantite']=v;changed();})),
          const SizedBox(width:8),
          Expanded(child:TextFormField(key:ValueKey('price-$i-${lines[i]['produit_id']}'),initialValue:lines[i]['prix_vendu_unitaire'],
            keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:InputDecoration(labelText:widget.tr('Prix vendu (DH)')),
            onChanged:(v){lines[i]['prix_vendu_unitaire']=v;changed();})),
          IconButton(onPressed:lines.length==1?null:(){setState(()=>lines.removeAt(i));changed();},icon:const Icon(Icons.delete_outline))
        ])
      ])),
      OutlinedButton.icon(onPressed:(){setState(()=>lines.add({'produit_id':'','quantite':'1','prix_vendu_unitaire':'0'}));},
        icon:const Icon(Icons.add),label:Text(widget.tr('Ajouter une ligne'))),
      const SizedBox(height:12),
      TextField(controller:remise,decoration:InputDecoration(labelText:widget.tr('Remise (DH)')),onChanged:(_)=>changed()),
      const SizedBox(height:12),
      const SizedBox(height:8),
      TextField(controller:avance,focusNode:amountFocus,decoration:InputDecoration(labelText:widget.tr('Montant donné (DH)')),onChanged:(_)=>changed()),
      Wrap(spacing:8,children:[
        OutlinedButton(onPressed:(){avance.text='0';changed();},child:Text(widget.tr('0'))),
        OutlinedButton(onPressed:()=>amountFocus.requestFocus(),child:Text(widget.tr('Avance'))),
        OutlinedButton(onPressed:(){if(preview!=null){avance.text=moneyInput(preview!['total']);changed();}},child:Text(widget.tr('Tout payé')))]),
      DropdownButtonFormField<String>(initialValue:mode,items:const [
        DropdownMenuItem(value:'ESPECES',child:Text('Espèces')),DropdownMenuItem(value:'VIREMENT',child:Text('Virement'))],
        onChanged:(v)=>setState(()=>mode=v??'ESPECES')),
      CheckboxListTile(value:confirm,onChanged:(v)=>setState(()=>confirm=v??false),title:Text(widget.tr('Confirmer une vente sous le prix achat'))),
      if(preview!=null) Text('${widget.tr('Total')} ${dh(preview!['total'])} · ${widget.tr('Reste à payer')} ${dh(preview!['reste'])} · ${widget.tr('Monnaie à rendre')} ${dh(preview!['monnaie'])}',
        style:Theme.of(context).textTheme.titleMedium),
      if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
    ]))),
    actions:[TextButton(onPressed:busy?null:()=>Navigator.pop(context),child:Text(widget.tr('Annuler'))),
      FilledButton(onPressed:busy?null:save,child:Text(widget.tr('Enregistrer')))],
  );
}
