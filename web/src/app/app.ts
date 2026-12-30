import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';

type Row = Record<string, any>;
type Field = { key: string; label: string; type?: string; optional?: boolean; options?: Row[] };
@Component({
  selector: 'app-root', imports: [FormsModule, NgTemplateOutlet], templateUrl: './app.html', styleUrl: './app.css'
})
export class App implements OnInit {
  private readonly change = inject(ChangeDetectorRef);
  private refresh() { this.change.markForCheck(); }
  private id() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
    const h = Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
    return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
  }
  names = ['Accueil','Produits','Stock','Nouvelle vente','Clients et crédits','Historique des ventes','Rapports','Paramètres','Alertes d’expiration'];
  arabicNames = ['الرئيسية','المنتجات','المخزون','بيع جديد','الزبناء والديون','سجل المبيعات','التقارير','الإعدادات','تنبيهات الصلاحية'];
  navigation = [0,2,3,4,5,8,6,7];
  icons = [
    'M3 10 12 3l9 7v10h-6v-6H9v6H3z',
    'M3 7 12 3l9 4v10l-9 4-9-4z M3 7l9 5 9-5 M12 12v9',
    'M3 9 12 3l9 6v12H3z M7 12h10v9 M7 16h10',
    'M2 4h3l3 12h11l3-9H6 M9 20h1 M18 20h1',
    'M3 21v-3a6 6 0 0 1 12 0v3 M8 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0 M17 5a4 4 0 0 1 0 7 M17 15a6 6 0 0 1 4 6',
    'M3 12a9 9 0 1 0 3-7L3 8 M3 3v5h5 M12 7v5l4 2',
    'M3 21h18 M6 17v-6 M12 17V4 M18 17V8',
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
    'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M9 20a3 3 0 0 0 6 0'
  ];
  metricIcons = [1,3,6,2];
  metricEmoji = ['📦','🛒','📈','🪙'];
  metricClasses = ['blue','green','purple','amber'];
  dateFrom = ''; dateTo = '';
  todayLabel = new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  homeDateText = localStorage.getItem('anis-home-date') || new Date().toLocaleDateString('fr-FR',{timeZone:'Africa/Casablanca'});
  homeDateError = '';
  saveHomeDate() {
    const m=this.homeDateText.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if(!m) { this.homeDateError='Format : jj/mm/aaaa'; return; }
    const iso=m[3]+'-'+m[2]+'-'+m[1], d=new Date(iso+'T12:00:00Z');
    if(!Number.isFinite(d.getTime()) || d.toISOString().slice(0,10)!==iso) { this.homeDateError='Date invalide'; return; }
    localStorage.setItem('anis-home-date',this.homeDateText); this.homeDateError='';
  }
  resetHomeDate() {
    localStorage.removeItem('anis-home-date');
    this.homeDateText=new Date().toLocaleDateString('fr-FR',{timeZone:'Africa/Casablanca'}); this.homeDateError='';
  }
  get metrics() {
    const d=this.dashboard;
    return [
      {label:'Total produits',value:String((d['produits'] || []).length),note:'Références enregistrées'},
      {label:'Ventes totales',value:this.money(d['chiffre_affaires']),note:'Période choisie'},
      {label:'Bénéfice réalisé',value:this.money(d['benefice_ventes']),note:'Sur les ventes'},
      {label:'Valeur du stock',value:this.money(d['valeur_stock']),note:'Au prix d’achat'}
    ];
  }
  section = 0;
  showStockDetails = false;
  deleteAfterCancellation = false;
  light = false; arabic = true; language: 'fr'|'ar'|'en' = 'ar'; loading = false; offline = false; localMode = false; logoAvailable = false; error = ''; notice = '';
  data: Row[] = []; dashboard: Row = {}; monthlyDashboard: Row = {}; products: Row[] = []; clients: Row[] = [];
  search = ''; period = 'mois'; modal = ''; fields: Field[] = []; form: Row = {};
  endpoint = ''; method = 'POST'; busy = false; photo: File | null = null;
  cart: Row[] = []; saleClient = ''; discount = 0; advance = 0; mode = 'ESPECES';
  saleProductId = ''; saleQuantity = 1; salePrice = 0;
  logoVersion = 0;
  get logoUrl() { return this.localMode && this.logoAvailable ? '/api/parametres/logo?v='+this.logoVersion : 'aniss-logo.jpg'; }
  async uploadLogo(event: Event) {
    const input=event.target as HTMLInputElement, file=input.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5*1024*1024) throw Error('Logo limité à 5 Mo.');
      const data=new FormData(); data.append('file',file);
      await this.api('/parametres/logo','POST',data);
      this.logoAvailable=true; this.logoVersion=Date.now(); this.notice='Logo enregistré';
      setTimeout(()=>{this.notice='';this.refresh();},3000);
    } catch(e) { this.error=(e as Error).message; }
    finally { input.value=''; this.refresh(); }
  }
  saleDate = new Date().getFullYear()+'-'+String(new Date().getMonth()+1).padStart(2,'0')+'-'+String(new Date().getDate()).padStart(2,'0');
  saleId = ''; paymentId = ''; confirmBelowCost = false; preview: Row = {}; previewTimer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  ngOnInit() {
    this.light = localStorage.getItem('anis-theme') === 'light';
    this.setInitialLanguage(localStorage.getItem('anis-language'));
    fetch('/api/local').then(r => r.ok ? r.json() : null).then(async v => {
      this.localMode = v?.local === true;
      if (this.localMode) {
        const p = await this.api('/preferences');
        this.light = p.theme === 'light'; this.setInitialLanguage(p.langue);
        this.logoAvailable = !!(await this.api('/parametres')).chemin_logo;
      }
      this.refresh();
    }).catch(() => {});
    this.load();
    window.addEventListener('online', () => this.load());
    window.addEventListener('offline', () => { if (!this.localMode) this.offline = true; });
  }
  private savePreferences() {
    if (this.localMode) this.api('/preferences','POST',{theme:this.light?'light':'dark',langue:this.language}).catch(e=>{this.error=e.message;this.refresh();});
  }
  toggleTheme() { this.light = !this.light; localStorage.setItem('anis-theme', this.light ? 'light' : 'dark'); this.savePreferences(); }
  async backup(restore: boolean) {
    try {
      const result = await this.api(restore ? '/restauration' : '/sauvegarde', 'POST', {});
      if (result.ok) { this.notice = 'Sauvegarde créée'; setTimeout(() => this.notice = '', 3000); }
    } catch (e) { this.error = (e as Error).message; }
    finally { this.refresh(); }
  }
  private setInitialLanguage(lang: string | null) { this.language = lang === 'fr' || lang === 'en' ? lang : 'ar'; this.arabic = this.language === 'ar'; }
  setLanguage(lang: 'fr'|'ar'|'en') { this.setInitialLanguage(lang); localStorage.setItem('anis-language',lang); this.savePreferences(); }
  toggleLanguage() { this.setLanguage(this.arabic ? 'fr' : 'ar'); }
  tr(s: string) {
    const words: Record<string,string> = {'Espace de gestion':'مساحة الإدارة','Bonjour Anis':'مرحبا أنيس','Nouvelle vente':'عملية بيع جديدة','Chiffre d’affaires':'رقم المعاملات','Bénéfice':'الربح','Stock disponible':'المخزون المتوفر','Crédits à récupérer':'الديون المتبقية','Évolution des ventes':'تطور المبيعات','À surveiller':'للمتابعة','Ventes récentes':'المبيعات الأخيرة','Rechercher':'بحث','Ajouter un produit':'إضافة منتج','Nouvel achat':'شراء جديد','Ajouter un client':'إضافة زبون','Enregistrer':'حفظ','Annuler':'إلغاء','Fermer':'إغلاق','Réessayer':'إعادة المحاولة','Paramètres':'الإعدادات','Aucune donnée':'لا توجد بيانات','Connexion indisponible':'الاتصال غير متاح','Ajouter au panier':'أضف إلى السلة','Total':'المجموع','Quantité':'الكمية','Prix':'الثمن','Nom':'الاسم','Photo':'صورة','Modifier':'تعديل','Ce mois':'هذا الشهر','Aujourd’hui':'اليوم','Cette année':'هذه السنة'};
    Object.assign(words, {
      'Prix de vente estimé (DH)':'ثمن البيع التقديري (درهم)','Voir les détails':'عرض التفاصيل','Masquer les détails':'إخفاء التفاصيل','Prix de vente non renseigné':'ثمن البيع غير محدد',
      'Supprimer':'حذف','Actions':'إجراءات','Modifier vente':'تعديل البيع',
      'Modifier produit':'تعديل المنتج',
      'Nom du produit':'اسم المنتج','Date d’expiration':'تاريخ انتهاء الصلاحية',
      'Quantité initiale':'الكمية الأولية',
      'Propriétaire':'المالك','Gestion de votre activité':'إدارة نشاطك','Voici la situation de votre salle aujourd’hui.':'إليك وضع قاعتك اليوم.',
      'Situation actuelle':'الوضع الحالي','Période choisie':'الفترة المختارة','Encaissé':'المقبوض','Voir':'عرض','Voir les crédits':'عرض الديون','Tout voir':'عرض الكل',
      'Déclarer une perte':'تسجيل خسارة','Archiver':'أرشفة','unités':'وحدات','Panier':'السلة','Client':'الزبون','Vente comptoir':'بيع مباشر',
      'Remise (DH)':'الخصم (درهم)','Montant donné (DH)':'المبلغ المدفوع (درهم)','Mode':'الطريقة','Espèces':'نقداً','Virement':'تحويل',
      'Tout payé':'دفع كامل','Enregistrer la vente':'حفظ البيع','Autoriser une vente sous le prix d’achat':'السماح بالبيع بأقل من ثمن الشراء',
      'Modifier':'تعديل','Encaisser':'قبض','Détails':'التفاصيل','Paramètres de la salle':'إعدادات القاعة','Données locales':'البيانات المحلية',
      'Enregistrez une sauvegarde pour transférer vos données sur un autre PC.':'احفظ نسخة لنقل البيانات إلى حاسوب آخر.',
      'Sauvegarder':'حفظ نسخة','Restaurer':'استعادة','Produit':'منتج','Achat':'شراء','Perte':'خسارة','Paiement':'دفع','Annulation':'إلغاء',
      'Nom de la salle':'اسم القاعة','Seuil stock bas':'حد المخزون المنخفض','Catégorie':'الفئة','Marque':'العلامة','Format':'الحجم',
      'Goût':'النكهة','Prix conseillé (DH)':'السعر المقترح (درهم)','Seuil de stock bas':'حد المخزون المنخفض','Téléphone':'الهاتف',
      'Note':'ملاحظة','Quantité':'الكمية','Prix achat (DH)':'ثمن الشراء (درهم)','Date achat':'تاريخ الشراء','Expire le':'تاريخ الانتهاء',
      'Fournisseur':'المورد','Lot':'الدفعة','Motif':'السبب','Date':'التاريخ','Photo':'صورة','Logo':'الشعار','Choisir':'اختر',
      'Montant (DH)':'المبلغ (درهم)','Motif de l’annulation':'سبب الإلغاء','Détail vente':'تفاصيل البيع','Reçu PDF':'وصل PDF',
      'Annuler la vente':'إلغاء البيع','Aujourd’hui':'اليوم','Ce mois':'هذا الشهر','Cette année':'هذه السنة'
    });
    Object.assign(words, {
      'Produits':'المنتجات','Total produits':'إجمالي المنتجات','Ventes totales':'إجمالي المبيعات','Bénéfice réalisé':'الأرباح المحققة','Références enregistrées':'الأصناف المسجلة','Période choisie':'الفترة المختارة',
      'Sur les ventes':'على المبيعات','Valeur du stock':'قيمة المخزون','Au prix d’achat':'بثمن الشراء',
      'Du':'من','Au':'إلى','État':'الحالة','PAYEE':'مدفوع','PARTIELLE':'جزئي','NON_PAYEE':'غير مدفوع','ANNULEE':'ملغى',
      'Détails':'التفاصيل','Unités':'وحدات','Détail vente':'تفاصيل البيع','Thème':'المظهر',
      'Alerte rouge (jours)':'تنبيه أحمر (أيام)','Alerte orange (jours)':'تنبيه برتقالي (أيام)',
      'Catégories séparées par des virgules':'الفئات مفصولة بفواصل','Sombre':'داكن','Clair':'فاتح',
      'Expiré':'منتهي الصلاحية','Abîmé':'تالف','Comptoir':'بيع مباشر'
    });
    const english: Record<string,string> = {
      'Prix de vente estimé (DH)':'Estimated selling price (DH)','Voir les détails':'View details','Masquer les détails':'Hide details','Prix de vente non renseigné':'Selling price not set',
      'Supprimer':'Delete','Actions':'Actions','Modifier vente':'Edit sale',
      'Modifier produit':'Edit product',
      'Nom du produit':'Product name','Date d’expiration':'Expiry date',
      'Quantité initiale':'Initial quantity',
      'Accueil':'Home','Stock':'Inventory','Produits':'Products','Nouvelle vente':'New sale','Clients et crédits':'Customers & credit','Historique des ventes':'Sales history','Alertes d’expiration':'Expiry alerts','Rapports':'Reports','Paramètres':'Settings',
      'Tableau de bord':'Dashboard','Total produits':'Total products','Ventes totales':'Total sales','Bénéfice réalisé':'Realised profit','Gestion de votre activité':'Manage your business','Voici la situation de votre salle aujourd’hui.':'Your business overview today.',
      'Chiffre d’affaires':'Revenue','Bénéfice':'Profit','Valeur du stock':'Inventory value','Références enregistrées':'Products recorded','Période choisie':'Selected period','Sur les ventes':'On sales','Au prix d’achat':'At purchase cost',
      'Évolution des ventes':'Sales trend','Ventes récentes':'Recent sales','Rechercher':'Search','Ajouter un produit':'Add product','Nouvel achat':'New purchase','Ajouter un client':'Add customer','Enregistrer':'Save','Annuler':'Cancel','Fermer':'Close','Réessayer':'Retry','Aucune donnée':'No data','Ajouter au panier':'Add to cart','Total':'Total','Quantité':'Quantity','Nom':'Name','Photo':'Photo','Modifier':'Edit','Ce mois':'This month','Aujourd’hui':'Today','Cette année':'This year',
      'Propriétaire':'Owner','Encaissé':'Collected','Déclarer une perte':'Record a loss','Archiver':'Archive','unités':'units','Panier':'Cart','Client':'Customer','Vente comptoir':'Walk-in customer','Remise (DH)':'Discount (DH)','Montant donné (DH)':'Amount paid (DH)','Mode':'Method','Espèces':'Cash','Virement':'Transfer','Tout payé':'Pay in full','Enregistrer la vente':'Save sale',
      'Produit':'Product','Catégorie':'Category','Marque':'Brand','Format':'Size','Goût':'Flavour','Prix conseillé (DH)':'Suggested price (DH)','Seuil de stock bas':'Low stock threshold','Téléphone':'Phone','Note':'Note','Prix achat (DH)':'Purchase price (DH)','Date achat':'Purchase date','Expire le':'Expires','Fournisseur':'Supplier','Lot':'Batch','Motif':'Reason','Date':'Date','Logo':'Logo','Choisir':'Choose','Montant (DH)':'Amount (DH)',
      'Encaisser':'Collect payment','Détails':'Details','Paramètres de la salle':'Business settings','Données locales':'Local data','Sauvegarder':'Back up','Restaurer':'Restore','Tout voir':'View all','Crédits à récupérer':'Outstanding credit','Annuler la vente':'Cancel sale','Reçu PDF':'PDF receipt','Détail vente':'Sale details',
      'PAYEE':'Paid','PARTIELLE':'Partial','NON_PAYEE':'Unpaid','ANNULEE':'Cancelled','Comptoir':'Walk-in','Du':'From','Au':'To','État':'Status','Sombre':'Dark','Clair':'Light','Vente sous le prix d’achat à confirmer.':'Confirm sale below purchase cost.'
    };
    return this.arabic ? words[s] || s : this.language === 'en' ? english[s] || s : s;
  }
  title(i: number) { return this.arabic ? this.arabicNames[i] : this.tr(this.names[i]); }
  money(n: any) { return ((Number(n) || 0) / 100).toLocaleString('fr-FR',{maximumFractionDigits:2}) + ' DH'; }
  cents(n: any) { const v = Number(String(n ?? '').replace(',','.')); if (!Number.isFinite(v) || v < 0) throw Error('Montant invalide'); return Math.round(v * 100); }
  date(v: any) { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('fr-FR'); }
  range() {
    const now = new Date(), start = new Date(now);
    if (this.period === 'annee') { start.setMonth(0,1); } else if (this.period === 'mois') { start.setDate(1); }
    const iso = (d: Date) => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    return '?debut=' + iso(start) + '&fin=' + iso(now);
  }
  async api(path: string, method = 'GET', body?: any): Promise<any> {
    let response: Response;
    try { response = await fetch('/api' + path, {method, headers: body && !(body instanceof FormData) ? {'Content-Type':'application/json'} : {}, body: body ? body instanceof FormData ? body : JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000)}); }
    catch { this.offline = true; throw Error(this.localMode ? 'Les données locales sont indisponibles. Réessayez.' : 'Connexion indisponible. Réessayez.'); }
    this.offline = false;
    if (!response.ok) { const e = await response.json().catch(() => ({})); throw Error(e.message || 'Erreur du serveur (' + response.status + ')'); }
    return response.json();
  }
  go(i: number) { this.section = i; this.showStockDetails=false; this.search = ''; this.error = ''; this.load(); }
  async load() {
    const g = ++this.generation; this.loading = true; this.error = '';
    const paths = ['/accueil?debut=0001-01-01&fin=9999-12-31','/produits','/stock','/produits','/clients','/ventes','/rapports'+this.range(),'/parametres','/stock'];
    try {
      const result = await this.api(paths[this.section]);
      if (g !== this.generation) return;
      this.data = Array.isArray(result) ? result : [];
      if ([0,6,7].includes(this.section)) this.dashboard = result;
      if (this.section === 0 || this.section === 6) this.chartData = this.makeChart();
      if (this.section === 0) {
        const now=new Date(), month=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
        const summary=await this.api('/accueil?debut='+month+'-01&fin='+month+'-31');
        if (g === this.generation) this.monthlyDashboard=summary;
      }
      if ([1,3].includes(this.section)) this.products = this.data;
      if (this.section === 2 || this.section === 3) {
        const [products, clients] = await Promise.all([this.api('/produits'), this.api('/clients')]);
        if (g === this.generation) { this.products = products; this.clients = clients; }
      }
    } catch (e) { if (g === this.generation) { this.error = String((e as Error).message); this.data = []; } }
    finally { if (g === this.generation) this.loading = false; this.refresh(); }
  }
  get filtered() { const q = this.search.toLowerCase(); return this.data.filter(r => Object.values(r).join(' ').toLowerCase().includes(q)); }
  get filteredProducts() { const q=this.search.toLowerCase(); return this.products.filter(p=>[p['nom'],p['marque'],p['categorie']].join(' ').toLowerCase().includes(q)); }
  get datedSales() { return this.filtered.filter(r => (!this.dateFrom || String(r['date_vente']).slice(0,10) >= this.dateFrom) && (!this.dateTo || String(r['date_vente']).slice(0,10) <= this.dateTo)); }
  get alerts() { return (this.dashboard['stock'] || []).filter((r: Row) => r['etat'] !== 'NORMAL' && r['quantite_restante'] > 0).slice(0,4); }
  get alertRows() { return this.filtered.filter(r => r['etat'] !== 'NORMAL' && r['quantite_restante'] > 0); }
  daysLeft(v: string) { return Math.ceil((new Date(v+'T12:00:00').getTime()-new Date(new Date().toDateString()+' 12:00:00').getTime())/86400000); }
  alertClass(v: string) { const days=this.daysLeft(v); return days <= 30 ? 'danger' : days <= 60 ? 'warning' : 'good'; }
  statusClass(s: string) { return s === 'PAYEE' ? 'good' : s === 'PARTIELLE' ? 'warning' : 'danger'; }
  chartHeight(n: number) { const max=Math.max(1,...(this.dashboard['par_jour'] || []).map((d: Row)=>Number(d.total))); return Math.max(3,Math.round(n/max*135)); }
  chartData = {points: [] as Row[],line:'',area:'',ticks:[] as {y:number;value:string}[]};
  private makeChart() {
    const rows: Row[]=this.dashboard['par_jour'] || [];
    const max=Math.max(10000,...rows.map(r=>Number(r['total'])));
    const points=rows.map((r,i)=>({x:50+i*410/Math.max(1,rows.length-1),y:145-Number(r['total'])/max*120,day:r['jour'],total:r['total']}));
    const line=points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
    return {points,line,area:points.length ? line+' L'+points[points.length-1].x+' 145 L50 145 Z' : '',ticks:[0,1,2,3,4].map(i=>({y:145-i*30,value:this.money(Math.round(max*i/4))}))};
  }
  open(kind: string, row: Row = {}) {
    this.deleteAfterCancellation=false;
    if (kind === 'Produit' && row['id']) { this.openProductEditor(row); return; }
    this.modal = kind; this.form = {...row}; this.photo = null; this.error = ''; this.method = row['id'] ? 'PUT' : 'POST';
    if (kind === 'Produit') {
      this.endpoint = '/produits' + (row['id'] ? '/' + row['id'] : '');
      if (!row['id']) {
        this.fields=[{key:'nom',label:'Nom du produit'},{key:'marque',label:'Marque'},{key:'prix_initial',label:'Prix achat (DH)',type:'money'},
          {key:'prix_vente_conseille',label:'Prix de vente estimé (DH)',type:'money'},
          {key:'quantite_initiale',label:'Quantité',type:'number'},
          {key:'expiration_initiale',label:'Date d’expiration',type:'date'}];
      }
    } else if (kind === 'Achat') {
      this.endpoint = '/lots' + (row['id'] ? '/' + row['id'] : ''); this.fields = [{key:'produit_id',label:'Produit',type:'select',options:this.products},{key:'quantite',label:'Quantité',type:'number'},{key:'prix_achat_unitaire',label:'Prix achat (DH)',type:'money'},{key:'date_achat',label:'Date achat',type:'date'},{key:'date_expiration',label:'Expire le',type:'date'},{key:'fournisseur',label:'Fournisseur'}];
      if (row['id']) { this.form['quantite']=row['quantite_achetee']; this.form['prix_achat_unitaire']=Number(row['prix_achat_unitaire'])/100; }
    } else if (kind === 'Perte') {
      this.endpoint = '/pertes'; this.fields = [{key:'lot_id',label:'Lot',type:'select',options:this.data.map(r=>({id:r['id'],nom:r['produit']+' · #'+r['id']}))},{key:'quantite',label:'Quantité',type:'number'},{key:'motif',label:'Motif',type:'select',options:[{id:'EXPIRE',nom:'Expiré'},{id:'ABIME',nom:'Abîmé'}]},{key:'date',label:'Date',type:'date'}];
    } else if (kind === 'Client') {
      this.endpoint = '/clients' + (row['id'] ? '/' + row['id'] : '');
      this.fields = [{key:'nom',label:'Nom'},{key:'telephone',label:'Téléphone',optional:true},{key:'note',label:'Note',optional:true}];
    } else if (kind === 'Paiement') {
      this.endpoint = '/clients/' + row['id'] + '/paiements'; this.method = 'POST'; this.form = {identifiant_unique:this.id(),mode:'ESPECES'};
      this.fields = [{key:'montant',label:'Montant (DH)',type:'money'},{key:'mode',label:'Mode',type:'select',options:[{id:'ESPECES',nom:'Espèces'},{id:'VIREMENT',nom:'Virement'}]}];
    } else if (kind === 'Annulation') {
      this.endpoint = '/ventes/' + row['id'] + '/annulation'; this.method = 'POST';
      this.form = {identifiant_unique:this.id()};
      this.fields = [{key:'motif',label:'Motif de l’annulation'}];
    } else if (kind === 'Paramètres') {
      this.endpoint = '/parametres'; this.method = 'PUT'; this.fields = [{key:'nom_salle',label:'Nom de la salle'},{key:'seuil_stock_bas',label:'Seuil stock bas',type:'number'},{key:'jours_alerte_rouge',label:'Alerte rouge (jours)',type:'number'},{key:'jours_alerte_orange',label:'Alerte orange (jours)',type:'number'},{key:'theme',label:'Thème',type:'select',options:[{id:'SOMBRE',nom:'Sombre'},{id:'CLAIR',nom:'Clair'}]},{key:'categories_texte',label:'Catégories séparées par des virgules',optional:true}];
      this.form['categories_texte'] = (row['categories'] || []).join(', ');
    } else { this.fields = []; }
  }
  productLots: Row[] = []; selectedLot = ''; productEdit: Row = {}; lotEdit: Row = {};
  async openProductEditor(p: Row) {
    try {
      this.productEdit={...p}; this.form={...p,prix_vente_conseille:Number(p['prix_vente_conseille'])/100}; this.photo=null; this.error='';
      this.productLots=(await this.api('/stock')).filter((l:Row)=>l['produit_id']===p['id']);
      this.selectedLot=this.productLots.length ? String(this.productLots[0]['id']) : '';
      this.selectLot(); this.modal='Modifier produit';
    } catch(e) { this.error=(e as Error).message; } finally { this.refresh(); }
  }
  selectLot() {
    const l=this.productLots.find(x=>String(x['id'])===this.selectedLot);
    this.lotEdit=l ? {...l,quantite:l['quantite_restante'],prix:Number(l['prix_achat_unitaire'])/100} : {quantite:0,prix:0,date_achat:this.saleDate,fournisseur:'Non renseigné'};
  }
  async saveProductEdit() {
    if(this.busy) return;
    try {
      const p=this.productEdit, l=this.lotEdit;
      if(!String(this.form['nom']||'').trim()) throw Error('Le nom est obligatoire.');
      this.busy=true;
      if(this.selectedLot) {
        const remaining=Number(l['quantite']), used=Number(l['quantite_achetee'])-Number(l['quantite_restante']);
        if(!Number.isSafeInteger(remaining)||remaining<0) throw Error('Quantité invalide.');
        await this.api('/lots/'+l['id'],'PUT',{produit_id:p['id'],quantite:remaining+used,prix_achat_unitaire:this.cents(l['prix']),date_achat:l['date_achat'],date_expiration:l['date_expiration'],fournisseur:l['fournisseur']});
      } else if(Number(l['quantite'])>0) {
        await this.api('/lots','POST',{produit_id:p['id'],quantite:Number(l['quantite']),prix_achat_unitaire:this.cents(l['prix']),date_achat:l['date_achat'],date_expiration:l['date_expiration'],fournisseur:l['fournisseur']});
      }
      await this.api('/produits/'+p['id'],'PUT',{...p,nom:this.form['nom'],marque:this.form['marque'],prix_vente_conseille:this.cents(this.form['prix_vente_conseille'])});
      if(this.photo) { const fd=new FormData(); fd.append('file',this.photo); await this.api('/produits/'+p['id']+'/photo','POST',fd); }
      this.modal=''; this.notice='Produit enregistré'; setTimeout(()=>this.notice='',3000); await this.load();
    } catch(e) { this.error=(e as Error).message; } finally { this.busy=false; this.refresh(); }
  }
  async save() {
    if (this.busy) return;
    try {
      const body: Row = {};
      for (const f of this.fields) {
        const v = this.form[f.key];
        if (v === undefined || v === null || v === '') { if (f.optional) continue; throw Error(f.label + ' est obligatoire.'); }
        body[f.key] = f.type === 'money' ? this.cents(v) : f.type === 'number' ? Number(v) : f.type === 'select' && !isNaN(Number(v)) ? Number(v) : v;
      }
      if (this.modal === 'Produit' && !this.form['id']) {
        body['stock_initial']={quantite:body['quantite_initiale'],prix_achat_unitaire:body['prix_initial'],date_achat:this.saleDate,date_expiration:body['expiration_initiale']};
        body['categorie']='Autres'; body['format']='Standard'; body['seuil_stock_bas']=10;
        for (const key of ['quantite_initiale','prix_initial','expiration_initiale']) delete body[key];
      }
      if (this.modal === 'Paiement') body['identifiant_unique'] = this.form['identifiant_unique'];
      if (this.modal === 'Annulation') { body['identifiant_unique'] = this.form['identifiant_unique']; body['mode'] = 'ESPECES'; }
      if (this.modal === 'Paramètres') {
        body['categories'] = String(body['categories_texte'] || '').split(',').map(s=>s.trim()).filter(Boolean);
        delete body['categories_texte'];
      }
      this.busy = true;
      const result = await this.api(this.endpoint,this.method,body);
      if(this.modal==='Annulation' && this.deleteAfterCancellation) {
        const saleId=this.endpoint.split('/')[2];
        await this.api('/ventes/'+saleId,'DELETE');
        this.deleteAfterCancellation=false;
      }
      if (this.modal === 'Client' && this.section === 3) this.saleClient=String(result.id);
      if (this.photo && this.modal === 'Produit') { const fd = new FormData(); fd.append('file',this.photo); await this.api('/produits/'+result.id+'/photo','POST',fd); }
      if (this.photo && this.modal === 'Paramètres') { const fd = new FormData(); fd.append('file',this.photo); await this.api('/parametres/logo','POST',fd); this.logoAvailable = true; this.logoVersion=Date.now(); }
      this.modal = ''; this.notice = 'Enregistré'; setTimeout(()=>this.notice='',3000); await this.load();
    } catch (e) { this.error = (e as Error).message; } finally { this.busy = false; this.refresh(); }
  }
  async remove(kind: 'produits'|'clients'|'lots', p: Row) {
    const message=kind==='produits' ? 'Retirer ce produit et son stock des listes ? Son historique sera conservé.' : kind==='clients' ? 'Retirer ce client de la liste ? Son historique sera conservé.' : 'Supprimer ce lot ?';
    if (!confirm(message)) return;
    try {
      await this.api('/'+kind+'/'+p['id'],'DELETE');
      if (kind==='clients' && this.saleClient===String(p['id'])) this.saleClient='';
      this.notice='Suppression effectuée'; setTimeout(()=>this.notice='',3000); await this.load();
    } catch(e) { this.error = (e as Error).message; } finally { this.refresh(); }
  }
  async purchaseFor(p: Row) {
    try {
      this.products=await this.api('/produits');
      this.open('Achat'); this.form['produit_id']=p['id']; this.form['date_achat']=this.saleDate;
    } catch(e) { this.error=(e as Error).message; } finally { this.refresh(); }
  }
  get selectedClient() { return this.clients.find(c=>String(c['id'])===String(this.saleClient)); }
  editSaleId = 0; editLines: Row[] = []; editDate = ''; editClient = ''; editDiscount = 0; editProduct = ''; editConfirm = false;
  async editSale(s: Row) {
    try {
      const [v,p,c]=await Promise.all([this.api('/ventes/'+s['id']),this.api('/produits'),this.api('/clients')]);
      this.products=p; this.clients=c; this.editSaleId=s['id']; this.editDate=v.date_vente.slice(0,10);
      this.editClient=v.client_id ? String(v.client_id) : ''; this.editDiscount=v.remise/100;
      const grouped=new Map<number,Row>();
      for (const l of v.lignes) {
        const key=l.produit_id*1000000000+l.prix_vendu_unitaire;
        const existing=grouped.get(key);
        if(existing) existing['quantite']+=l.quantite;
        else grouped.set(key,{produit_id:l.produit_id,nom:l.produit,quantite:l.quantite,prix:l.prix_vendu_unitaire/100});
      }
      this.editLines=[...grouped.values()]; this.editProduct=''; this.editConfirm=false; this.error=''; this.modal='Modifier vente';
    } catch(e) { this.error=(e as Error).message; } finally { this.refresh(); }
  }
  addEditLine() {
    const p=this.products.find(x=>String(x['id'])===String(this.editProduct));
    if(!p) return;
    this.editLines.push({produit_id:p['id'],nom:p['nom'],quantite:1,prix:p['prix_vente_conseille']/100}); this.editProduct='';
  }
  get editTotal() { return this.editLines.reduce((n,l)=>n+Number(l['quantite']||0)*Number(l['prix']||0),0)-Number(this.editDiscount||0); }
  async saveEditedSale() {
    if(this.busy) return;
    try {
      const body={date_vente:this.editDate,client_id:this.editClient?Number(this.editClient):null,remise:this.cents(this.editDiscount),confirmer_sous_achat:this.editConfirm,
        lignes:this.editLines.map(l=>({produit_id:Number(l['produit_id']),quantite:Number(l['quantite']),prix_vendu_unitaire:this.cents(l['prix'])}))};
      this.busy=true; await this.api('/ventes/'+this.editSaleId,'PUT',body);
      this.modal=''; this.notice='Vente modifiée'; setTimeout(()=>this.notice='',3000); await this.load();
    } catch(e) { this.error=(e as Error).message; } finally { this.busy=false; this.refresh(); }
  }
  add(p: Row) {
    if (!this.saleId) { this.saleId = this.id(); this.paymentId = this.id(); }
    const line = this.cart.find(l=>l['id']===p['id']);
    if (line) line['quantite']++; else this.cart.push({...p,quantite:1,prix_vendu_unitaire:Number(p['prix_vente_conseille'])/100});
    this.updatePreview();
  }
  selectSaleProduct() { const p=this.products.find(x=>String(x['id'])===String(this.saleProductId)); this.salePrice=p ? Number(p['prix_vente_conseille'])/100 : 0; }
  addSelected() {
    const p=this.products.find(x=>String(x['id'])===String(this.saleProductId));
    const q=Number(this.saleQuantity), price=Number(this.salePrice);
    if (!p || !Number.isSafeInteger(q) || q<1 || !Number.isFinite(price) || price<0) { this.error='Vérifiez le produit, la quantité et le prix.'; return; }
    const existing=this.cart.find(l=>l['id']===p['id']);
    if ((existing ? Number(existing['quantite']) : 0)+q > Number(p['stock'])) { this.error='Stock insuffisant.'; return; }
    if (!this.saleId) { this.saleId=this.id(); this.paymentId=this.id(); }
    if (existing) { existing['quantite']+=q; existing['prix_vendu_unitaire']=price; }
    else this.cart.push({...p,quantite:q,prix_vendu_unitaire:price});
    this.error=''; this.saleProductId=''; this.saleQuantity=1; this.salePrice=0; this.updatePreview();
  }
  saleBody() {
    return {identifiant_unique:this.saleId,identifiant_paiement:this.paymentId,date_vente:this.saleDate,client_id:this.saleClient ? Number(this.saleClient) : null,remise:this.cents(this.discount),montant_paye:this.cents(this.advance),mode:this.mode,confirmer_sous_achat:this.confirmBelowCost,lignes:this.cart.map(l=>({produit_id:l['id'],quantite:Number(l['quantite']),prix_vendu_unitaire:this.cents(l['prix_vendu_unitaire'])}))};
  }
  updatePreview() {
    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(async()=>{ try { this.preview = await this.api('/ventes/apercu','POST',this.saleBody()); } catch { this.preview = {}; } finally { this.refresh(); } },350);
  }
  async sell() {
    this.busy = true;
    try { await this.api('/ventes','POST',this.saleBody()); this.cart=[]; this.saleId=''; this.discount=0; this.advance=0; this.confirmBelowCost=false; this.saleClient=''; this.notice='Vente enregistrée'; setTimeout(()=>this.notice='',3000); await this.load(); }
    catch(e) { this.error=(e as Error).message; } finally { this.busy=false; this.refresh(); }
  }
  async detail(s: Row) {
    try { this.form = await this.api('/ventes/'+s['id']); this.modal='Détail vente'; } catch(e) { this.error=(e as Error).message; } finally { this.refresh(); }
  }
  async cancelSale() {
    this.open('Annulation',this.form);
  }
  async deleteSale(s: Row) {
    if(s['statut']==='ANNULEE') {
      if(!confirm('Retirer cette vente annulée de l’historique ?')) return;
      try { await this.api('/ventes/'+s['id'],'DELETE'); await this.load(); }
      catch(e) { this.error=(e as Error).message; } finally { this.refresh(); }
    } else {
      this.open('Annulation',s); this.deleteAfterCancellation=true;
    }
  }
  async exportSales() {
    try {
      const r=await this.api('/ventes/exporter','POST',{});
      if(r.ok) { this.notice='Export terminé'; setTimeout(()=>this.notice='',3000); }
    } catch(e) { this.error=(e as Error).message; } finally { this.refresh(); }
  }
}
