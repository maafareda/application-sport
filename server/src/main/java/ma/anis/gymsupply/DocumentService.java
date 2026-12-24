  package ma.anis.gymsupply;

import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.springframework.stereotype.Service;
import java.io.*;
import java.util.*;

@Service
public class DocumentService {
    private final ManagementService management;
    public DocumentService(ManagementService management) { this.management=management; }

    public byte[] receipt(long id) {
        var sale=management.detailVente(id);
        var lines=new ArrayList<String>();
        lines.add("Vente #" + id);
        lines.add("Client : " + Objects.toString(sale.get("client"),"Vente comptoir"));
        lines.add("Date : " + sale.get("date_vente"));
        lines.add("");
        for (var item : (List<Map<String,Object>>)sale.get("lignes")) {
            lines.add(item.get("produit") + " | " + item.get("quantite") + " x " + dh(item.get("prix_vendu_unitaire")));
        }
        lines.add("");
        lines.add("Total : " + dh(sale.get("total")));
        lines.add("Statut : " + sale.get("statut"));
        for(var payment:(List<Map<String,Object>>)sale.get("paiements"))
            lines.add(payment.get("type") + " : " + dh(payment.get("montant")));
        return pdf("ANIS GYM SUPPLY · REÇU",lines);
    }
    public byte[] report(java.time.LocalDate start, java.time.LocalDate end) {
        var report=management.rapport(start,end);
        var lines=new ArrayList<String>();
        lines.add("Période : " + start + " au " + end);
        for(String key:List.of("chiffre_affaires","benefice_ventes","encaisse","reste_a_recuperer","benefice_net","cout_pertes","valeur_stock"))
            lines.add(label(key) + " : " + dh(report.get(key)));
        return pdf("ANIS GYM SUPPLY · RAPPORT",lines);
    }
    public byte[] csv(java.time.LocalDate start,java.time.LocalDate end) {
        var report=management.rapport(start,end);
        var text=new StringBuilder("\ufeffIndicateur;Montant (centimes)\r\n");
        for(String key:List.of("chiffre_affaires","benefice_ventes","encaisse","reste_a_recuperer","benefice_net","cout_pertes","valeur_stock"))
            text.append(quote(label(key))).append(';').append(report.get(key)).append("\r\n");
        for(var day:(List<Map<String,Object>>)report.get("par_jour"))
            text.append(quote(day.get("jour").toString())).append(';').append(day.get("total")).append("\r\n");
        return text.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }
    private byte[] pdf(String title,List<String> content) {
        try(PDDocument document=new PDDocument(); ByteArrayOutputStream output=new ByteArrayOutputStream()) {
            var font=new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            var bold=new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
            PDPage page=new PDPage();
            document.addPage(page);
            PDPageContentStream stream=new PDPageContentStream(document,page);
            float y=750;
            stream.beginText();stream.setFont(bold,18);stream.newLineAtOffset(50,y);stream.showText(plain(title));stream.endText();y-=42;
            for(String line:content) {
                if(y<55) {stream.close();page=new PDPage();document.addPage(page);stream=new PDPageContentStream(document,page);y=750;}
                stream.beginText();stream.setFont(font,11);stream.newLineAtOffset(50,y);stream.showText(plain(line));stream.endText();y-=22;
            }
            stream.close();document.save(output);return output.toByteArray();
        } catch(IOException e) { throw new IllegalStateException("PDF non généré.",e); }
    }
    private static String plain(String s) {
        String value=java.text.Normalizer.normalize(Objects.toString(s,""),java.text.Normalizer.Form.NFD).replaceAll("\\p{M}+","").replaceAll("[^\\x20-\\x7E]"," ");
        return value.length()>100?value.substring(0,100):value;
    }
    private static String label(String key) {
        return switch(key){
            case "chiffre_affaires"->"Chiffre d'affaires";case "benefice_ventes"->"Benefice sur ventes";
            case "encaisse"->"Encaisse";case "reste_a_recuperer"->"Reste a recuperer";case "benefice_net"->"Benefice net";
            case "cout_pertes"->"Cout des pertes";case "valeur_stock"->"Valeur du stock";default->key;
        };
    }
    private static String dh(Object value) {
        long cents=value instanceof Number n?n.longValue():0;
        return String.format(Locale.FRANCE,"%,.2f DH",cents/100.0);
    }
    private static String quote(String value) { char q=(char)34; return q + value.replace(String.valueOf(q), "" + q + q) + q; }
}
