package ma.anis.gymsupply;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.nio.file.*;
import java.io.IOException;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
public class ManagementController {
    private final ManagementService service;
    private final DocumentService documents;
    private final Path images;
    public ManagementController(ManagementService service, DocumentService documents) {
        this.service=service;
        this.documents=documents;
        images=Path.of(System.getenv().getOrDefault("APP_IMAGES_DIR","./images")).toAbsolutePath().normalize();
    }
    @GetMapping("/parametres") public Object settings() { return service.settings(); }
    @PutMapping("/parametres") public Object settings(@RequestBody Map<String,Object> body) { return service.saveSettings(body); }
    @PostMapping("/parametres/logo")
    public Object logo(@RequestParam("file") MultipartFile file) throws IOException {
        String ext=switch (Objects.toString(file.getContentType(),"")) {
            case "image/jpeg" -> ".jpg";case "image/png" -> ".png";case "image/webp" -> ".webp";
            default -> throw new RegleException("Format du logo invalide.");
        };
        if(file.isEmpty()||file.getSize()>5*1024*1024)throw new RegleException("Logo limité à 5 Mo.");
        Files.createDirectories(images);
        String name="logo-"+UUID.randomUUID()+ext;
        Files.write(images.resolve(name),file.getBytes());
        service.setLogo(name);
        return Map.of("chemin_logo",name);
    }
    @GetMapping("/parametres/logo")
    public ResponseEntity<byte[]> logo() throws IOException {
        var settings=service.settings();Object raw=settings.get("chemin_logo");
        if(raw==null)return ResponseEntity.notFound().build();
        Path path=images.resolve(raw.toString()).normalize();
        if(!path.getParent().equals(images)||!Files.exists(path))return ResponseEntity.notFound().build();
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(path.toString().endsWith(".png")?"image/png":
            path.toString().endsWith(".webp")?"image/webp":"image/jpeg")).body(Files.readAllBytes(path));
    }
    @GetMapping("/produits") public Object produits() { return service.produits(); }
    @PostMapping("/produits") public Object createProduit(@RequestBody Map<String,Object> body) { return service.produit(body,null); }
    @PutMapping("/produits/{id}") public Object updateProduit(@PathVariable long id,@RequestBody Map<String,Object> body) { return service.produit(body,id); }
    @PostMapping("/produits/{id}/archive") public Object archive(@PathVariable long id) { return service.archive(id); }
    @PostMapping("/produits/{id}/photo")
    public Object photo(@PathVariable long id,@RequestParam("file") MultipartFile file) throws IOException {
        service.one("select id from produit where id=?",id);
        String ext=switch (Objects.toString(file.getContentType(),"")) {
            case "image/jpeg" -> ".jpg";
            case "image/png" -> ".png";
            case "image/webp" -> ".webp";
            default -> throw new RegleException("Format photo invalide.");
        };
        if (file.isEmpty() || file.getSize()>5*1024*1024) throw new RegleException("Photo limitée à 5 Mo.");
        Files.createDirectories(images);
        String name=UUID.randomUUID()+ext;
        Files.write(images.resolve(name),file.getBytes());
        // Le nom enregistré permet de retrouver la photo dans le dossier persistant.
        service.setPhoto(id,name);
        return Map.of("chemin_image",name);
    }
    @GetMapping("/produits/{id}/photo")
    public ResponseEntity<byte[]> photo(@PathVariable long id) throws IOException {
        var p=service.one("select chemin_image from produit where id=?",id);
        if (p.get("chemin_image")==null) return ResponseEntity.notFound().build();
        Path path=images.resolve(p.get("chemin_image").toString()).normalize();
        if (!path.getParent().equals(images) || !Files.exists(path)) return ResponseEntity.notFound().build();
        String name=path.getFileName().toString();
        String type=name.endsWith(".png")?"image/png":name.endsWith(".webp")?"image/webp":"image/jpeg";
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(type)).body(Files.readAllBytes(path));
    }
    @GetMapping("/stock") public Object stock() { return service.stock(); }
    @PostMapping("/lots/apercu")
    public Object apercuAchat(@RequestBody Map<String,Object> body) {
        long product=ManagementService.number(body,"produit_id",1);
        long quantity=ManagementService.number(body,"quantite",1), cost=ManagementService.number(body,"prix_achat_unitaire",0);
        var p=service.one("select prix_vente_conseille from produit where id=?",product);
        long price=((Number)p.get("prix_vente_conseille")).longValue();
        return Map.of("cout_total",Math.multiplyExact(quantity,cost),
            "marge_prevue",Math.multiplyExact(quantity,price-cost));
    }
    @PostMapping("/lots") public Object achat(@RequestBody Map<String,Object> body) { return service.achat(body); }
    @PostMapping("/pertes") public Object perte(@RequestBody Map<String,Object> body) { return service.perte(body); }
    @GetMapping("/clients") public Object clients() { return service.clients(); }
    @PostMapping("/clients") public Object createClient(@RequestBody Map<String,Object> body) { return service.client(body,null); }
    @PutMapping("/clients/{id}") public Object updateClient(@PathVariable long id,@RequestBody Map<String,Object> body) { return service.client(body,id); }
    @PostMapping("/clients/{id}/paiements") public Object encaisser(@PathVariable long id,@RequestBody Map<String,Object> body) { return service.encaisser(id,body); }
    @GetMapping(value="/ventes/{id}/recu.pdf",produces=MediaType.APPLICATION_PDF_VALUE)
    public byte[] receipt(@PathVariable long id) { return documents.receipt(id); }
    @GetMapping(value="/rapports/export.pdf",produces=MediaType.APPLICATION_PDF_VALUE)
    public byte[] pdf(@RequestParam LocalDate debut,@RequestParam LocalDate fin) { return documents.report(debut,fin); }
    @GetMapping(value="/rapports/export.csv",produces="text/csv")
    public byte[] csv(@RequestParam LocalDate debut,@RequestParam LocalDate fin) { return documents.csv(debut,fin); }
    @GetMapping("/ventes") public Object ventes() { return service.ventes(); }
    @GetMapping("/ventes/{id}") public Object detail(@PathVariable long id) { return service.detailVente(id); }
    @PostMapping("/ventes") public Object vendre(@RequestBody Map<String,Object> body) { return service.vendre(body); }
    @PostMapping("/ventes/{id}/annulation") public Object annuler(@PathVariable long id,@RequestBody Map<String,Object> body) { return service.annuler(id,body); }
    @GetMapping("/accueil")
    public Object accueil(@RequestParam LocalDate debut,@RequestParam LocalDate fin) {
        var result=new LinkedHashMap<String,Object>(service.rapport(debut,fin));
        result.put("produits",service.produits());
        result.put("stock",service.stock());
        result.put("clients",service.clients());
        result.put("ventes",service.ventes().stream().limit(5).toList());
        return result;
    }
    @PostMapping("/ventes/apercu")
    public Object apercu(@RequestBody Map<String,Object> body) {
        Object raw=body.get("lignes");
        if (!(raw instanceof List<?> lines)) throw new RegleException("Panier invalide.");
        long total=0;
        for (Object line:lines) {
            if (!(line instanceof Map<?,?>)) throw new RegleException("Ligne invalide.");
            @SuppressWarnings("unchecked") var row=(Map<String,Object>)line;
            total=Math.addExact(total,Math.multiplyExact(ManagementService.number(row,"quantite",1),
                ManagementService.number(row,"prix_vendu_unitaire",0)));
        }
        long remise=ManagementService.number(body,"remise",0), avance=ManagementService.number(body,"montant_paye",0);
        if (remise>total) throw new RegleException("Remise superieure au total.");
        total-=remise;
        return Map.of("total",total,"reste",Math.max(0,total-avance),"monnaie",Math.max(0,avance-total));
    }
    @GetMapping("/rapports")
    public Object rapport(@RequestParam LocalDate debut,@RequestParam LocalDate fin) { return service.rapport(debut,fin); }
    @ExceptionHandler(RegleException.class)
    public ResponseEntity<Map<String,String>> invalid(RegleException e) {
        return ResponseEntity.badRequest().body(Map.of("message",e.getMessage()));
    }
}
