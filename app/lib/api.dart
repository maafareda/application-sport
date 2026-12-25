part of 'main.dart';

String isoDate(DateTime d) => '${d.year.toString().padLeft(4,'0')}-${d.month.toString().padLeft(2,'0')}-${d.day.toString().padLeft(2,'0')}';
String displayDate(dynamic value) {
  final d=DateTime.tryParse(value?.toString() ?? '');
  return d==null ? '—' : '${d.day.toString().padLeft(2,'0')}/${d.month.toString().padLeft(2,'0')}/${d.year}';
}
String dh(dynamic cents) {
  final n=cents is num ? cents.round() : int.tryParse(cents?.toString() ?? '') ?? 0;
  final s=(n~/100).toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ' ');
  final fraction=n.abs()%100;
  return '$s${fraction==0?'':',${fraction.toString().padLeft(2,'0')}'} DH';
}
int cents(String value) {
  final normalized=value.trim().replaceAll(' ','').replaceAll(',','.');
  if (!RegExp(r'^\d+(\.\d{1,2})?$').hasMatch(normalized)) throw const FormatException('Montant invalide');
  final parts=normalized.split('.');
  return int.parse(parts[0])*100 + (parts.length==1?0:int.parse(parts[1].padRight(2,'0')));
}
String uniqueId() {
  final r=math.Random.secure();
  final b=List<int>.generate(16, (_) => r.nextInt(256));
  b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
  final h=b.map((n)=>n.toRadixString(16).padLeft(2,'0')).join();
  return '${h.substring(0,8)}-${h.substring(8,12)}-${h.substring(12,16)}-${h.substring(16,20)}-${h.substring(20)}';
}
class ApiException implements Exception {
  const ApiException(this.message);
  final String message;
  @override String toString()=>message;
}
class GymApi {
  GymApi(this.base);
  final String base;
  Uri uri(String path) {
    final root=Uri.tryParse(base.trim());
    if (root==null || !['http','https'].contains(root.scheme) || root.host.isEmpty) {
      throw const ApiException('Adresse du serveur invalide.');
    }
    return Uri.parse('${base.trim().replaceAll(RegExp(r'/+$'),'')}/api$path');
  }
  Future<dynamic> call(String path,{String method='GET',Map<String,dynamic>? body}) async {
    final client=HttpClient()..connectionTimeout=const Duration(seconds: 8);
    try {
      final req=await client.openUrl(method,uri(path)).timeout(const Duration(seconds: 12));
      if (body!=null) {req.headers.contentType=ContentType.json;req.write(jsonEncode(body));}
      final res=await req.close().timeout(const Duration(seconds: 20));
      final text=await utf8.decoder.bind(res).join();
      dynamic data;
      try { data=text.isEmpty?null:jsonDecode(text); }
      on FormatException { throw const ApiException('Réponse du serveur invalide. Réessayez plus tard.'); }
      if (res.statusCode>=400) throw ApiException(data is Map ? data['message']?.toString() ?? 'Erreur serveur (${res.statusCode})' : 'Erreur serveur (${res.statusCode})');
      return data;
    } on SocketException {
      throw const ApiException('Pas de connexion : rien n’est enregistré');
    } on HttpException {
      throw const ApiException('Pas de connexion : rien n’est enregistré');
    } on TimeoutException {
      throw const ApiException('Délai de connexion dépassé. Vérifiez Internet puis réessayez.');
    } finally {client.close(force:true);}
  }
  Future<Uint8List?> image(int id) async {
    final c=HttpClient()..connectionTimeout=const Duration(seconds: 8);
    try {
      final res=await (await c.getUrl(uri('/produits/$id/photo'))).close();
      if(res.statusCode!=200) return null;
      return Uint8List.fromList(await res.fold<List<int>>([], (a,b)=>a..addAll(b)));
    } catch (_) {return null;} finally {c.close(force:true);}
  }
  Future<void> upload(int id,String path) async => uploadPath('/produits/$id/photo',path);
  Future<void> uploadLogo(String path) async => uploadPath('/parametres/logo',path);
  Future<void> uploadPath(String endpoint,String path) async {
    final bytes=await File(path).readAsBytes();
    if(bytes.length>5*1024*1024) throw const ApiException('Photo limitée à 5 Mo.');
    final ext=path.toLowerCase().split('.').last;
    final type=switch(ext){'jpg'||'jpeg'=>'image/jpeg','png'=>'image/png','webp'=>'image/webp',_=>throw const ApiException('Format photo invalide.')};
    final boundary='Anis${uniqueId()}';
    final c=HttpClient()..connectionTimeout=const Duration(seconds:8);
    try {
      final r=await c.postUrl(uri(endpoint));
      r.headers.set(HttpHeaders.contentTypeHeader,'multipart/form-data; boundary=$boundary');
      r.add(utf8.encode('--$boundary\r\nContent-Disposition: form-data; name="file"; filename="photo.$ext"\r\nContent-Type: $type\r\n\r\n'));
      r.add(bytes);r.add(utf8.encode('\r\n--$boundary--\r\n'));
      final res=await r.close();await res.drain<void>();
      if(res.statusCode>=400) throw const ApiException('Photo non enregistrée.');
    } finally {c.close(force:true);}
  }
}
Future<String?> choosePhoto() async {
  final result=await Process.run('powershell.exe',['-NoProfile','-WindowStyle','Hidden','-Command',
    'Add-Type -AssemblyName System.Windows.Forms; \$d = New-Object System.Windows.Forms.OpenFileDialog; \$d.Filter = "Photos|*.jpg;*.jpeg;*.png;*.webp"; if (\$d.ShowDialog() -eq "OK") { \$d.FileName }']);
  final path=result.stdout.toString().trim();
  return result.exitCode==0 && path.isNotEmpty ? path : null;
}

extension _WorkspaceApi on _WorkspaceState {
  Future<String?> savePath(String suggestion) async {
    final result=await Process.run('powershell.exe',['-NoProfile','-WindowStyle','Hidden','-Command',
      'Add-Type -AssemblyName System.Windows.Forms; \$d=New-Object System.Windows.Forms.SaveFileDialog; \$d.FileName="$suggestion"; \$d.Filter="Documents|*.pdf;*.csv"; if(\$d.ShowDialog() -eq "OK"){\$d.FileName}']);
    final path=result.stdout.toString().trim();
    return result.exitCode==0 && path.isNotEmpty?path:null;
  }
  Future<void> download(String path,String name) async {
    final target=await savePath(name);if(target==null)return;
    try{
      final c=HttpClient()..connectionTimeout=const Duration(seconds:8);
      try{
        final res=await (await c.getUrl(api.uri(path))).close();
        if(res.statusCode>=400)throw const ApiException('Export impossible.');
        final bytes=await res.fold<List<int>>([], (a,b)=>a..addAll(b));
        await File(target).writeAsBytes(bytes,flush:true);
      }finally{c.close(force:true);}
      message(tr('Document exporté'));
    }catch(e){message(e.toString());}
  }
}
