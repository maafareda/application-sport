package ma.anis.gymsupply;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;

@Service
public class ManagementService {
    private final JdbcTemplate db;
    private final ZoneId zone = ZoneId.of("Africa/Casablanca");
    public ManagementService(JdbcTemplate db) { this.db = db; }

    static String text(Map<String,Object> m, String key) {
        String s = Objects.toString(m.get(key), "").trim();
        if (s.isEmpty()) throw new RegleException("Champ obligatoire : " + key);
        return s;
    }
    static String optional(Map<String,Object> m, String key) {
        String s = Objects.toString(m.get(key), "").trim();
        return s.isEmpty() ? null : s;
    }
    static long number(Map<String,Object> m, String key, long minimum) {
        try {
            long n = Long.parseLong(Objects.toString(m.get(key), ""));
            if (n < minimum) throw new NumberFormatException();
            return n;
        } catch (NumberFormatException e) { throw new RegleException("Valeur invalide : " + key); }
    }
    static UUID uuid(Map<String,Object> m, String key) {
        try { return UUID.fromString(text(m,key)); }
        catch (IllegalArgumentException e) { throw new RegleException("Identifiant invalide : " + key); }
    }
    static LocalDate date(Map<String,Object> m, String key) {
        try { return LocalDate.parse(text(m,key)); }
        catch (DateTimeException e) { throw new RegleException("Date invalide : " + key); }
    }
    Map<String,Object> one(String sql, Object... args) {
        var rows = db.queryForList(sql,args);
        if (rows.isEmpty()) throw new RegleException("Élément introuvable.");
        return rows.getFirst();
    }
    public Map<String,Object> settings() {
        var result=new LinkedHashMap<>(one("select id,nom_salle,chemin_logo,seuil_stock_bas,jours_alerte_orange,jours_alerte_rouge,theme from parametres where id=1"));
        result.put("categories",db.queryForList("select unnest(categories) from parametres where id=1",String.class));
        return result;
    }
    @Transactional
    public Map<String,Object> saveSettings(Map<String,Object> m) {
        String name=optional(m,"nom_salle"),theme=optional(m,"theme");
        long stock= m.containsKey("seuil_stock_bas")?number(m,"seuil_stock_bas",0):-1;
        long orange=m.containsKey("jours_alerte_orange")?number(m,"jours_alerte_orange",1):-1;
        long red=m.containsKey("jours_alerte_rouge")?number(m,"jours_alerte_rouge",1):-1;
        if(theme!=null && !Set.of("CLAIR","SOMBRE").contains(theme))throw new RegleException("Thème invalide.");
        if(red>=0 && orange>=0 && red>=orange)throw new RegleException("Le délai rouge doit être plus court que le délai orange.");
        if(m.containsKey("categories") && m.get("categories") instanceof List<?> categories) {
            if(categories.isEmpty())throw new RegleException("Ajoutez au moins une catégorie.");
            db.execute((org.springframework.jdbc.core.ConnectionCallback<Void>) connection -> {
                try(var statement=connection.prepareStatement("""
                    update parametres set nom_salle=coalesce(?,nom_salle),
                    seuil_stock_bas=coalesce(?,seuil_stock_bas),
                    jours_alerte_orange=coalesce(?,jours_alerte_orange),
                    jours_alerte_rouge=coalesce(?,jours_alerte_rouge),
                    theme=coalesce(?,theme),categories=? where id=1
                    """)) {
                    if(name==null)statement.setNull(1,java.sql.Types.VARCHAR);else statement.setString(1,name);
                    if(stock<0)statement.setNull(2,java.sql.Types.INTEGER);else statement.setLong(2,stock);
                    if(orange<0)statement.setNull(3,java.sql.Types.INTEGER);else statement.setLong(3,orange);
                    if(red<0)statement.setNull(4,java.sql.Types.INTEGER);else statement.setLong(4,red);
                    if(theme==null)statement.setNull(5,java.sql.Types.VARCHAR);else statement.setString(5,theme);
                    var array=connection.createArrayOf("text",categories.stream().map(Object::toString).toArray());
                    statement.setArray(6,array);statement.executeUpdate();
                }
                return null;
            });
        } else {
            db.update("""
                update parametres set nom_salle=coalesce(?,nom_salle),
                seuil_stock_bas=coalesce(?,seuil_stock_bas),
                jours_alerte_orange=coalesce(?,jours_alerte_orange),
                jours_alerte_rouge=coalesce(?,jours_alerte_rouge),theme=coalesce(?,theme) where id=1
                """,name,stock<0?null:stock,orange<0?null:orange,red<0?null:red,theme);
        }
        return settings();
    }
    public void setLogo(String name) { db.update("update parametres set chemin_logo=? where id=1",name); }
    public List<Map<String,Object>> produits() {
        return db.queryForList("""
            select p.*, coalesce((select sum(l.quantite_restante) from lot l
              where l.produit_id=p.id and l.date_expiration > current_date),0) as stock
            from produit p order by p.nom
            """);
    }
    @Transactional
    public Map<String,Object> produit(Map<String,Object> m, Long id) {
        String nom=text(m,"nom"), marque=text(m,"marque"), categorie=text(m,"categorie"), format=text(m,"format");
        String gout=optional(m,"gout");
        long prix=number(m,"prix_vente_conseille",0), seuil=number(m,"seuil_stock_bas",0);
        if (id == null) {
            id=db.queryForObject("""
                insert into produit(nom,marque,categorie,format,gout,prix_vente_conseille,seuil_stock_bas)
                values (?,?,?,?,?,?,?) returning id
                """,Long.class,nom,marque,categorie,format,gout,prix,seuil);
        } else {
            int n=db.update("""
                update produit set nom=?,marque=?,categorie=?,format=?,gout=?,prix_vente_conseille=?,seuil_stock_bas=? where id=?
                """,nom,marque,categorie,format,gout,prix,seuil,id);
            if (n==0) throw new RegleException("Produit introuvable.");
        }
        return one("select * from produit where id=?",id);
    }
    public void setPhoto(long id, String name) {
        db.update("update produit set chemin_image=? where id=?",name,id);
    }
    public Map<String,Object> archive(long id) {
        if (db.update("update produit set archive=true where id=?",id)==0) throw new RegleException("Produit introuvable.");
        return one("select * from produit where id=?",id);
    }
    public List<Map<String,Object>> stock() {
        return db.queryForList("""
            select l.*,p.nom as produit, p.marque,
              case when l.date_expiration <= current_date then 'EXPIRE'
              when l.date_expiration < current_date+(select jours_alerte_rouge from parametres where id=1) then 'MOINS_30'
              when l.date_expiration < current_date+(select jours_alerte_orange from parametres where id=1) then 'MOINS_60' else 'NORMAL' end as etat
            from lot l join produit p on p.id=l.produit_id
            order by l.date_expiration,l.id
            """);
    }
    @Transactional
    public Map<String,Object> achat(Map<String,Object> m) {
        long produit=number(m,"produit_id",1), q=number(m,"quantite",1), prix=number(m,"prix_achat_unitaire",0);
        LocalDate achat=date(m,"date_achat"), expiration=date(m,"date_expiration");
        if (!expiration.isAfter(achat)) throw new RegleException("L’expiration doit suivre la date d’achat.");
        var p=one("select * from produit where id=?",produit);
        if (Boolean.TRUE.equals(p.get("archive"))) throw new RegleException("Produit archivé.");
        Long id=db.queryForObject("""
            insert into lot(produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur)
            values (?,?,?,?,?,?,?) returning id
            """,Long.class,produit,achat,expiration,q,q,prix,text(m,"fournisseur"));
        return one("select * from lot where id=?",id);
    }
    @Transactional
    public Map<String,Object> perte(Map<String,Object> m) {
        long lot=number(m,"lot_id",1), q=number(m,"quantite",1);
        String motif=text(m,"motif");
        if (!Set.of("EXPIRE","ABIME").contains(motif)) throw new RegleException("Motif invalide.");
        var row=one("select * from lot where id=? for update",lot);
        if (((Number)row.get("quantite_restante")).longValue()<q) throw new RegleException("Quantité supérieure au stock.");
        db.update("update lot set quantite_restante=quantite_restante-? where id=?",q,lot);
        Long id=db.queryForObject("insert into perte(lot_id,quantite,motif,date_perte) values (?,?,?,?) returning id",
            Long.class,lot,q,motif,date(m,"date"));
        return one("select * from perte where id=?",id);
    }
    public List<Map<String,Object>> clients() {
        return db.queryForList("""
            select c.*,
              coalesce((select sum(v.total) from vente v where v.client_id=c.id and v.statut<>'ANNULEE'),0) as total_achats,
              coalesce((select sum(case when p.type='ENCAISSEMENT' then p.montant else -p.montant end)
                from paiement p join vente v on v.id=p.vente_id where v.client_id=c.id),0) as total_paye,
              coalesce((select sum(v.total) from vente v where v.client_id=c.id and v.statut<>'ANNULEE'),0)
              - coalesce((select sum(case when p.type='ENCAISSEMENT' then p.montant else -p.montant end)
                from paiement p join vente v on v.id=p.vente_id where v.client_id=c.id),0) as reste_du
            from client c order by c.nom
            """);
    }
    @Transactional
    public Map<String,Object> client(Map<String,Object> m, Long id) {
        String nom=text(m,"nom"), tel=optional(m,"telephone"), note=optional(m,"note");
        if (tel!=null && db.queryForObject("select count(*) from client where telephone=? and (?::bigint is null or id<>?)",Long.class,tel,id,id)>0)
            throw new RegleException("Ce téléphone est déjà utilisé.");
        if (id==null) id=db.queryForObject("insert into client(nom,telephone,note) values (?,?,?) returning id",Long.class,nom,tel,note);
        else if (db.update("update client set nom=?,telephone=?,note=? where id=?",nom,tel,note,id)==0) throw new RegleException("Client introuvable.");
        return one("select * from client where id=?",id);
    }
    public List<Map<String,Object>> ventes() {
        return db.queryForList("""
            select v.*,c.nom as client from vente v left join client c on c.id=v.client_id
            order by v.date_vente desc,v.id desc limit 1000
            """);
    }
    public Map<String,Object> detailVente(long id) {
        var result=new LinkedHashMap<>(one("select v.*,c.nom as client from vente v left join client c on c.id=v.client_id where v.id=?",id));
        result.put("lignes",db.queryForList("""
            select lv.*,p.nom as produit from ligne_vente lv join lot l on l.id=lv.lot_id
            join produit p on p.id=l.produit_id where lv.vente_id=? order by lv.id
            """,id));
        result.put("paiements",db.queryForList("select * from paiement where vente_id=? order by date_paiement,id",id));
        return result;
    }
    private long paid(long id) {
        return db.queryForObject("""
            select coalesce(sum(case when type='ENCAISSEMENT' then montant else -montant end),0)
            from paiement where vente_id=?
            """,Long.class,id);
    }
    private void payment(long sale, UUID uuid, long amount, String mode, String type) {
        if (!Set.of("ESPECES","VIREMENT").contains(mode)) throw new RegleException("Mode de paiement invalide.");
        db.update("insert into paiement(identifiant_unique,vente_id,date_paiement,montant,mode,type) values (?,?,now(),?,?,?)",
            uuid,sale,amount,mode,type);
    }
    private static UUID derived(UUID request, long sale) {
        return UUID.nameUUIDFromBytes((request + ":" + sale).getBytes(StandardCharsets.UTF_8));
    }
    @SuppressWarnings("unchecked")
    @Transactional
    public Map<String,Object> vendre(Map<String,Object> m) {
        UUID uuid=uuid(m,"identifiant_unique");
        Long client=m.get("client_id")==null ? null : number(m,"client_id",1);
        long remise=number(m,"remise",0), avance=number(m,"montant_paye",0);
        Object raw=m.get("lignes");
        if (!(raw instanceof List<?> items) || items.isEmpty()) throw new RegleException("Panier vide.");
        var inserted=db.queryForList("""
            insert into vente(identifiant_unique,date_vente,client_id,total,remise,statut)
            values (?,now(),?,0,?,'NON_PAYEE') on conflict (identifiant_unique) do nothing returning id
            """,uuid,client,remise);
        if (inserted.isEmpty()) return detailVente(((Number)one("select id from vente where identifiant_unique=?",uuid).get("id")).longValue());
        long id=((Number)inserted.getFirst().get("id")).longValue();
        var lines=new ArrayList<Map<String,Object>>();
        for (Object item:items) {
            if (!(item instanceof Map<?,?>)) throw new RegleException("Ligne invalide.");
            lines.add((Map<String,Object>)item);
        }
        lines.sort(Comparator.comparingLong(l -> number(l,"produit_id",1)));
        long total=0, cout=0;
        for (var line:lines) {
            long product=number(line,"produit_id",1), q=number(line,"quantite",1), price=number(line,"prix_vendu_unitaire",0);
            var p=one("select * from produit where id=?",product);
            if (Boolean.TRUE.equals(p.get("archive"))) throw new RegleException("Produit archivé.");
            var lots=db.queryForList("""
                select * from lot where produit_id=? and quantite_restante>0 and date_expiration>?
                order by date_expiration,id for update
                """,product,LocalDate.now(zone));
            long remaining=q;
            for (var lot:lots) {
                if (remaining==0) break;
                long take=Math.min(remaining,((Number)lot.get("quantite_restante")).longValue());
                long lotId=((Number)lot.get("id")).longValue(), cost=((Number)lot.get("prix_achat_unitaire")).longValue();
                if (price<cost && !Boolean.TRUE.equals(m.get("confirmer_sous_achat"))) throw new RegleException("Vente sous le prix d’achat à confirmer.");
                cout=Math.addExact(cout,Math.multiplyExact(take,cost));
                db.update("update lot set quantite_restante=quantite_restante-? where id=?",take,lotId);
                db.update("insert into ligne_vente(vente_id,lot_id,quantite,prix_vendu_unitaire,prix_achat_unitaire) values (?,?,?,?,?)",
                    id,lotId,take,price,cost);
                remaining-=take;
            }
            if (remaining>0) throw new RegleException("Stock insuffisant.");
            total=Math.addExact(total,Math.multiplyExact(q,price));
        }
        if (remise>total) throw new RegleException("Remise supérieure au total.");
        total-=remise;
        if (total<cout && !Boolean.TRUE.equals(m.get("confirmer_sous_achat"))) throw new RegleException("Vente sous le prix achat a confirmer.");
        if (avance>total) throw new RegleException("Paiement supérieur au total.");
        if (avance<total && client==null) throw new RegleException("Un client est obligatoire pour un crédit.");
        if (avance>0) payment(id,uuid(m,"identifiant_paiement"),avance,text(m,"mode"),"ENCAISSEMENT");
        String status=avance==total?"PAYEE":avance==0?"NON_PAYEE":"PARTIELLE";
        db.update("update vente set total=?,statut=? where id=?",total,status,id);
        return detailVente(id);
    }
    @Transactional
    public Map<String,Object> encaisser(long client, Map<String,Object> m) {
        UUID request=uuid(m,"identifiant_unique");
        long amount=number(m,"montant",1);
        var inserted=db.queryForList("""
            insert into demande_paiement(identifiant_unique,client_id,montant) values (?,?,?)
            on conflict do nothing returning identifiant_unique
            """,request,client,amount);
        if (inserted.isEmpty()) return Map.of("deja_enregistre",true);
        var sales=db.queryForList("""
            select * from vente where client_id=? and statut in ('NON_PAYEE','PARTIELLE')
            order by date_vente,id for update
            """,client);
        long remaining=amount;
        for (var sale:sales) {
            long id=((Number)sale.get("id")).longValue(), total=((Number)sale.get("total")).longValue();
            long already=paid(id), take=Math.min(remaining,total-already);
            if (take<=0) continue;
            payment(id,derived(request,id),take,text(m,"mode"),"ENCAISSEMENT");
            db.update("update vente set statut=? where id=?",already+take==total?"PAYEE":"PARTIELLE",id);
            remaining-=take;
            if (remaining==0) break;
        }
        if (remaining>0) throw new RegleException("Montant supérieur au reste dû.");
        return Map.of("montant",amount);
    }
    @Transactional
    public Map<String,Object> annuler(long id, Map<String,Object> m) {
        String motif=text(m,"motif");
        var sale=one("select * from vente where id=? for update",id);
        if ("ANNULEE".equals(sale.get("statut"))) throw new RegleException("Vente déjà annulée.");
        long amount=paid(id);
        var lines=db.queryForList("select lot_id,sum(quantite) as q from ligne_vente where vente_id=? group by lot_id order by lot_id",id);
        for (var line:lines) db.update("update lot set quantite_restante=quantite_restante+? where id=?",line.get("q"),line.get("lot_id"));
        if (amount>0) payment(id,uuid(m,"identifiant_unique"),amount,text(m,"mode"),"REMBOURSEMENT");
        db.update("update vente set statut='ANNULEE', motif_annulation=? where id=?",motif,id);
        return Map.of("vente_id",id,"remboursement",amount);
    }
    public Map<String,Object> rapport(LocalDate debut, LocalDate fin) {
        if (fin.isBefore(debut)) throw new RegleException("Période invalide.");
        var start=java.sql.Timestamp.from(debut.atStartOfDay(zone).toInstant());
        var end=java.sql.Timestamp.from(fin.plusDays(1).atStartOfDay(zone).toInstant());
        var result=new LinkedHashMap<String,Object>(one("""
            select coalesce(sum(total),0) as chiffre_affaires,
              coalesce(sum(total),0)-coalesce((select sum(lv.quantite*lv.prix_achat_unitaire)
                from ligne_vente lv join vente v on v.id=lv.vente_id
                where v.statut<>'ANNULEE' and v.date_vente>=? and v.date_vente<?),0) as benefice_ventes
            from vente where statut<>'ANNULEE' and date_vente>=? and date_vente<?
            """,start,end,start,end));
        result.putAll(one("""
            select coalesce(sum(case when type='ENCAISSEMENT' then montant else -montant end),0) as encaisse
            from paiement where date_paiement>=? and date_paiement<?
            """,start,end));
        result.putAll(one("""
            select coalesce(sum(pe.quantite*l.prix_achat_unitaire),0) as cout_pertes
            from perte pe join lot l on l.id=pe.lot_id where pe.date_perte between ? and ?
            """,debut,fin));
        result.putAll(one("""
            select coalesce(sum(quantite_restante*prix_achat_unitaire),0) as valeur_stock
            from lot
            """));
        result.putAll(one("""
            select coalesce(sum(v.total-coalesce(p.paye,0)),0) as reste_a_recuperer
            from vente v left join (select vente_id,sum(case when type='ENCAISSEMENT' then montant else -montant end) as paye
              from paiement group by vente_id) p on p.vente_id=v.id where v.statut<>'ANNULEE'
            """));
        result.put("benefice_net",((Number)result.get("benefice_ventes")).longValue()-((Number)result.get("cout_pertes")).longValue());
        result.put("par_jour",db.queryForList("""
            select (date_vente at time zone 'Africa/Casablanca')::date as jour,sum(total) as total
            from vente where statut<>'ANNULEE' and date_vente>=? and date_vente<?
            group by jour order by jour
            """,start,end));
        result.put("par_produit",db.queryForList("""
            select p.id,p.nom,p.marque,sum(lv.quantite) as quantite,
              sum(lv.quantite*(lv.prix_vendu_unitaire-lv.prix_achat_unitaire)) as marge_avant_remise
            from ligne_vente lv join vente v on v.id=lv.vente_id join lot l on l.id=lv.lot_id
            join produit p on p.id=l.produit_id
            where v.statut<>'ANNULEE' and v.date_vente>=? and v.date_vente<?
            group by p.id,p.nom,p.marque order by quantite desc
            """,start,end));
        return result;
    }
}
