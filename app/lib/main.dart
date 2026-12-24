import 'dart:convert';
import 'dart:async';
import 'dart:io';
import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

part 'pages.dart';
part 'api.dart';
part 'forms.dart';

void main() => runApp(const GymSupplyApp());

class GymSupplyApp extends StatelessWidget {
  const GymSupplyApp({super.key, this.loadSavedPreferences = true});
  final bool loadSavedPreferences;

  @override
  Widget build(BuildContext context) => Workspace(loadSavedPreferences: loadSavedPreferences);
}

class Workspace extends StatefulWidget {
  const Workspace({super.key, this.loadSavedPreferences = true});
  final bool loadSavedPreferences;
  @override
  State<Workspace> createState() => _WorkspaceState();
}

final messengerKey = GlobalKey<ScaffoldMessengerState>();
const gold = Color(0xfff5c542);
const sections = ['Accueil','Produits','Stock','Vendre','Clients et crédits','Ventes','Rapports','Paramètres'];
const sectionIcons = [Icons.home_outlined,Icons.inventory_2_outlined,Icons.warehouse_outlined,Icons.shopping_cart_outlined,Icons.people_outline,Icons.history,Icons.bar_chart,Icons.settings_outlined];

class _WorkspaceState extends State<Workspace> {
  bool light = false;
  bool arabic = false;
  int section = 0;
  String server = '';
  late File preferences;
  late BuildContext uiContext;
  int period = 1;
  String search = '';
  bool ready = false;
  final Map<String, Future<dynamic>> requests = {};
  final searchFocus = FocusNode();

  @override
  void initState() {
    super.initState();
    if (widget.loadSavedPreferences) {loadPreferences();} else {ready = true;}
  }

  Future<void> loadPreferences() async {
    final root = Platform.environment['LOCALAPPDATA'] ?? Directory.systemTemp.path;
    preferences = File('$root/AnisGymSupply/preferences.json');
    try {
      if (await preferences.exists()) {
        final data = jsonDecode(await preferences.readAsString()) as Map<String,dynamic>;
        light = data['light'] == true;
        arabic = data['arabic'] == true;
        server = data['server'] as String? ?? '';
      }
    } catch (_) {
      // Des préférences illisibles sont remplacées par les valeurs par défaut.
    }
    if (mounted) setState(() => ready = true);
  }

  Future<void> savePreferences() async {
    try {
      await preferences.parent.create(recursive: true);
      await preferences.writeAsString(jsonEncode({'light':light,'arabic':arabic,'server':server}));
    } on FileSystemException {
      if (mounted) message(tr('Préférences non enregistrées'));
    }
  }

  @override
  void dispose() {
    searchFocus.dispose();
    super.dispose();
  }

  void update(VoidCallback action) => setState(action);
  void message(String text) {
    messengerKey.currentState?.showSnackBar(SnackBar(content: Text(text),duration: const Duration(seconds: 3)));
  }
  String tr(String text) => arabic ? (arabicText[text] ?? text) : text;
  void navigate(int index) => setState(() {section=index;search='';});

  ThemeData theme(bool isLight) {
    final bg = isLight ? const Color(0xfff5f4f0) : const Color(0xff101113);
    final panel = isLight ? Colors.white : const Color(0xff191b1f);
    final scheme = ColorScheme.fromSeed(seedColor: gold, brightness: isLight ? Brightness.light : Brightness.dark).copyWith(
      primary: isLight ? const Color(0xff916000) : gold,
      surface: panel,
    );
    return ThemeData(useMaterial3: true, colorScheme: scheme, scaffoldBackgroundColor: bg,
      cardTheme: CardThemeData(color: panel, elevation: 0, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14),side: BorderSide(color: scheme.outlineVariant))),
      inputDecorationTheme: const InputDecorationTheme(border: OutlineInputBorder()),
    );
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      scaffoldMessengerKey: messengerKey,
      debugShowCheckedModeBanner: false,
      title: 'Anis Gym Supply',
      theme: theme(light),
      builder: (context, child) => Directionality(textDirection: arabic ? TextDirection.rtl : TextDirection.ltr, child: child!),
      home: !ready ? const Scaffold(body: Center(child: CircularProgressIndicator())) : Builder(builder: (context) {
        uiContext=context;
        return Shortcuts(
          shortcuts: const {
            SingleActivator(LogicalKeyboardKey.f2): OpenSaleIntent(),
            SingleActivator(LogicalKeyboardKey.keyF, control: true): SearchIntent(),
          },
          child: Actions(actions: {
            OpenSaleIntent: CallbackAction<OpenSaleIntent>(onInvoke: (_) {navigate(3); return null;}),
            SearchIntent: CallbackAction<SearchIntent>(onInvoke: (_) {searchFocus.requestFocus(); return null;}),
          },
            child: Focus(autofocus: true, child: Scaffold(body: LayoutBuilder(builder: (context, constraints) {
              final compact = constraints.maxWidth < 900;
              return Row(children: [
                Container(width: compact ? 72 : 224, decoration: BoxDecoration(color: Theme.of(context).colorScheme.surface,
                  border: BorderDirectional(end: BorderSide(color: Theme.of(context).colorScheme.outlineVariant))),
                  child: Column(children: [
                    Padding(padding: const EdgeInsets.all(12), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                      Container(width: 40,height: 40,decoration: BoxDecoration(color: gold,borderRadius: BorderRadius.circular(10)),
                        alignment: Alignment.center,child: const Text('A',style: TextStyle(color: Colors.black,fontSize: 24,fontWeight: FontWeight.w900))),
                      if (!compact) const Expanded(child: Padding(padding: EdgeInsetsDirectional.only(start: 10),child: Text('ANIS GYM\nSUPPLY',style: TextStyle(fontWeight: FontWeight.w800,letterSpacing: 1.2)))),
                    ])),
                    const Divider(),
                    Expanded(child: ListView(padding: const EdgeInsets.all(8), children: [
                      for (var i=0;i<sections.length;i++)
                        Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: Tooltip(message: tr(sections[i]),
                          child: InkWell(borderRadius: BorderRadius.circular(10),onTap: () => navigate(i),
                            child: Container(height: 46,padding: const EdgeInsets.symmetric(horizontal: 12),
                              decoration: BoxDecoration(borderRadius: BorderRadius.circular(10),color: section == i ? gold.withValues(alpha: .16) : Colors.transparent),
                              child: Row(mainAxisAlignment: compact ? MainAxisAlignment.center : MainAxisAlignment.start,children: [
                                Icon(sectionIcons[i],color: section == i ? Theme.of(context).colorScheme.primary : null),
                                if (!compact) ...[const SizedBox(width: 12), Expanded(child: Text(tr(sections[i]),style: TextStyle(fontWeight: section == i ? FontWeight.bold : FontWeight.normal)))]
                              ]))))),
                    ])),
                    if (!compact) const Padding(padding: EdgeInsets.all(16),child: Row(children: [CircleAvatar(child: Text('A')),SizedBox(width: 10),Text('Anis',style: TextStyle(fontWeight: FontWeight.bold))])),
                  ])),
                Expanded(child: Column(children: [
                  Padding(padding: const EdgeInsets.symmetric(horizontal: 24,vertical: 12),child: Row(children: [
                    if (!compact) Expanded(child: Text(tr('Espace de gestion'),style: Theme.of(context).textTheme.titleSmall)) else const Spacer(),
                    IconButton(tooltip: tr('Changer le thème'),onPressed: () {update(() => light = !light); savePreferences();},icon: Icon(light ? Icons.dark_mode_outlined : Icons.light_mode_outlined)),
                    TextButton(onPressed: () {update(() => arabic = !arabic);savePreferences();},child: Text(arabic ? 'FR' : 'العربية')),
                  ])),
                  const Divider(height: 1),
                  Expanded(child: pageContent(context)),
                ])),
              ]);
            })))));
      }),
    );
  }
}

class OpenSaleIntent extends Intent { const OpenSaleIntent(); }
class SearchIntent extends Intent { const SearchIntent(); }

const arabicText = <String,String>{
  'Accueil':'الرئيسية','Produits':'المنتجات','Stock':'المخزون','Vendre':'البيع','Clients et crédits':'الزبناء والديون',
  'Ventes':'المبيعات','Rapports':'التقارير','Paramètres':'الإعدادات','Espace de gestion':'مساحة الإدارة',
  'Changer le thème':'تغيير المظهر','Préférences non enregistrées':'تعذر حفظ التفضيلات','Bonjour Anis':'مرحبا أنيس',
  'Situation actuelle':'الوضع الحالي','Nouvelle vente':'عملية بيع جديدة','Chiffre d’affaires':'رقم المعاملات',
  'Bénéfice sur ventes':'ربح المبيعات','Encaissé':'المبلغ المحصل','Reste à récupérer':'المبلغ المتبقي للتحصيل',
  'À surveiller':'للمتابعة','Ventes récentes':'المبيعات الأخيرة','Évolution des ventes':'تطور المبيعات',
  'Payée':'مدفوعة','Partielle':'جزئية','Impayée':'غير مدفوعة','Annulée':'ملغاة','Disponible':'متوفر','Expiré':'منتهي','Expire sous 30 jours':'ينتهي خلال 30 يوما','Expire sous 60 jours':'ينتهي خلال 60 يوما',
  'Bientôt disponible':'قريبا','Adresse du serveur':'عنوان الخادم','Enregistrer':'حفظ','Annuler':'إلغاء',
  'Pas de connexion : rien n’est enregistré':'لا يوجد اتصال، لم يتم حفظ أي شيء',
  'Configurer le serveur':'إعداد الخادم','Galerie':'معرض المكونات','Mode clair':'الوضع الفاتح','Mode sombre':'الوضع الداكن',
  'Reçu PDF':'إيصال PDF','Exporter PDF':'تصدير PDF','Exporter CSV':'تصدير CSV','Document exporté':'تم تصدير المستند',
};
