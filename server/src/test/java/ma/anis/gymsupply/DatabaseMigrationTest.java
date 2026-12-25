package ma.anis.gymsupply;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;



import org.testcontainers.DockerClientFactory;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@Testcontainers

class DatabaseMigrationTest {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17");

    @org.junit.jupiter.api.BeforeAll
    static void migrate() {
        Flyway.configure()
            .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
            .locations("classpath:db/migration")
            .load().migrate();
    }

    private static volatile String restartedJdbcUrl;

    private static String jdbcUrl() {
        return restartedJdbcUrl == null ? POSTGRES.getJdbcUrl() : restartedJdbcUrl;
    }

    private Connection connection() throws SQLException {
        return DriverManager.getConnection(jdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
    }

    @Test
    void applicationStartsWithPostgres() {
        try (var context = new org.springframework.boot.builder.SpringApplicationBuilder(GymSupplyApplication.class)
            .web(org.springframework.boot.WebApplicationType.NONE)
            .run("--spring.datasource.url=" + jdbcUrl(),
                 "--spring.datasource.username=" + POSTGRES.getUsername(),
                 "--spring.datasource.password=" + POSTGRES.getPassword())) {
            assertTrue(context.isActive());
            var service=context.getBean(ManagementService.class);
            assertEquals("Anis Gym Supply",service.settings().get("nom_salle"));
            var updated=service.saveSettings(Map.of("theme","CLAIR","categories",List.of("Proteines","Créatine")));
            assertEquals("CLAIR",updated.get("theme"));
            assertEquals(List.of("Proteines","Créatine"),updated.get("categories"));
        }
    }

    @Test
    void migrationsCreateAllTablesWithoutDemoData() throws SQLException {
        try (Connection c = connection(); Statement s = c.createStatement();
             var rs = s.executeQuery("select count(*) from information_schema.tables where table_schema='public' and table_name in ('produit','lot','client','vente','ligne_vente','paiement','perte')")) {
            assertTrue(rs.next());
            assertEquals(7, rs.getInt(1));
        }
        try (Connection c = connection(); Statement s = c.createStatement();
             var rs = s.executeQuery("select count(*) from produit where nom='Whey Gold Standard'")) {
            assertTrue(rs.next());
            assertEquals(0, rs.getInt(1));
        }
    }

    @Test
    void databaseRejectsNegativeAmountsAndInvalidQuantities() throws SQLException {
        try (Connection c = connection(); Statement s = c.createStatement()) {
            assertThrows(SQLException.class, () -> s.executeUpdate("""
                insert into produit(nom,marque,categorie,format,prix_vente_conseille,seuil_stock_bas)
                values ('Test','Test','Test','1 kg',-1,0)
                """));
            assertThrows(SQLException.class, () -> s.executeUpdate("""
                insert into produit(nom,marque,categorie,format,prix_vente_conseille,seuil_stock_bas)
                values ('Test','Test','Test','1 kg',100,-1)
                """));
            try (var rs = s.executeQuery("""
                insert into produit(nom,marque,categorie,format,prix_vente_conseille,seuil_stock_bas)
                values ('Lot test','Test','Test','1 kg',100,0) returning id
                """)) {
                assertTrue(rs.next());
                long id = rs.getLong(1);
                assertThrows(SQLException.class, () -> s.executeUpdate("""
                    insert into lot(produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur)
                    values (%d,current_date,current_date+1,1,-1,100,'Test')
                    """.formatted(id)));
                assertThrows(SQLException.class, () -> s.executeUpdate("""
                    insert into lot(produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur)
                    values (%d,current_date,current_date,1,1,100,'Test')
                    """.formatted(id)));
            }
        }
    }

    @Test
    void demoMigrationIsOptionalAndPopulatesExpectedData() throws SQLException {
        Flyway.configure()
            .dataSource(jdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
            .schemas("demo_test").defaultSchema("demo_test")
            .locations("classpath:db/migration", "classpath:db/demo")
            .load().migrate();
        try (Connection c = connection(); Statement s = c.createStatement()) {
            for (var expected : new String[][]{{"produit","4"},{"lot","6"},{"client","3"},{"vente","5"}}) {
                try (var rs = s.executeQuery("select count(*) from demo_test." + expected[0])) {
                    assertTrue(rs.next());
                    assertEquals(Integer.parseInt(expected[1]), rs.getInt(1));
                }
            }
            try (var rs = s.executeQuery("select count(*) from demo_test.vente where statut='PARTIELLE'")) {
                assertTrue(rs.next());
                assertEquals(2, rs.getInt(1));
            }
        }
    }

    @Test
    void dataSurvivesPostgresRestart() throws Exception {
        long id;
        try (Connection c = connection(); Statement s = c.createStatement();
             var rs = s.executeQuery("""
                insert into produit(nom,marque,categorie,format,prix_vente_conseille,seuil_stock_bas)
                values ('Persistance test','Test','Test','1 kg',100,0) returning id
                """)) {
            assertTrue(rs.next());
            id = rs.getLong(1);
        }
        DockerClientFactory.instance().client().restartContainerCmd(POSTGRES.getContainerId()).exec();
        var inspected = DockerClientFactory.instance().client().inspectContainerCmd(POSTGRES.getContainerId()).exec();
        var bindings = inspected.getNetworkSettings().getPorts().getBindings();
        var binding = bindings.entrySet().stream().filter(e -> e.getKey().getPort() == 5432)
            .findFirst().orElseThrow().getValue()[0];
        restartedJdbcUrl = POSTGRES.getJdbcUrl().replaceFirst("localhost:[0-9]+", "localhost:" + binding.getHostPortSpec());
        Instant deadline = Instant.now().plus(Duration.ofSeconds(60));
        SQLException lastError = null;
        while (Instant.now().isBefore(deadline)) {
            try (Connection c = connection(); Statement s = c.createStatement();
                 var rs = s.executeQuery("select nom from produit where id=" + id)) {
                assertTrue(rs.next());
                assertEquals("Persistance test", rs.getString(1));
                return;
            } catch (SQLException e) {
                lastError = e;
                Thread.sleep(1000);
            }
        }
        fail("PostgreSQL indisponible après redémarrage", lastError);
    }
    @Test
    void salesUseEarliestLotAndRepeatedRequestDoesNotChangeStockTwice() throws Exception {
        long product, client, firstLot, secondLot;
        try (Connection c=connection(); Statement s=c.createStatement()) {
            try (var rs=s.executeQuery("""
                insert into produit(nom,marque,categorie,format,prix_vente_conseille,seuil_stock_bas)
                values ('FIFO','Test','Test','1 kg',300,0) returning id
                """)) { rs.next();product=rs.getLong(1); }
            try (var rs=s.executeQuery("insert into client(nom) values ('Client FIFO') returning id")) { rs.next();client=rs.getLong(1); }
            try (var rs=s.executeQuery("""
                insert into lot(produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur)
                values (%d,current_date-30,current_date+30,2,2,100,'Test') returning id
                """.formatted(product))) { rs.next();firstLot=rs.getLong(1); }
            try (var rs=s.executeQuery("""
                insert into lot(produit_id,date_achat,date_expiration,quantite_achetee,quantite_restante,prix_achat_unitaire,fournisseur)
                values (%d,current_date-10,current_date+90,4,4,150,'Test') returning id
                """.formatted(product))) { rs.next();secondLot=rs.getLong(1); }
        }
        try(var context=new org.springframework.boot.builder.SpringApplicationBuilder(GymSupplyApplication.class)
            .web(org.springframework.boot.WebApplicationType.NONE)
            .run("--spring.datasource.url="+jdbcUrl(),"--spring.datasource.username="+POSTGRES.getUsername(),
                "--spring.datasource.password="+POSTGRES.getPassword())) {
            var service=context.getBean(ManagementService.class);
            String request="20000000-0000-4000-8000-000000000001";
            var body=new java.util.HashMap<String,Object>();
            body.put("identifiant_unique",request);
            body.put("identifiant_paiement","30000000-0000-4000-8000-000000000001");
            body.put("client_id",client);body.put("montant_paye",1500L);body.put("remise",0L);body.put("mode","ESPECES");
            body.put("lignes",List.of(Map.of("produit_id",product,"quantite",5L,"prix_vendu_unitaire",300L)));
            var sale=service.vendre(body);
            long saleId=((Number)sale.get("id")).longValue();
            assertEquals("PAYEE",sale.get("statut"));
            assertEquals(1500L,((Number)sale.get("total")).longValue());
            var documents=context.getBean(DocumentService.class);
            assertTrue(new String(documents.receipt(saleId),java.nio.charset.StandardCharsets.ISO_8859_1).startsWith("%PDF-"));
            var split=service.detailVente(saleId).get("lignes");
            assertEquals(2,((List<?>)split).size(),"La vente doit utiliser les deux lots FIFO.");
            body.put("identifiant_paiement","30000000-0000-4000-8000-000000000002");
            assertEquals(saleId,((Number)service.vendre(body).get("id")).longValue());
            try (Connection c=connection();Statement s=c.createStatement();
                 var rs=s.executeQuery("select quantite_restante from lot where id="+firstLot)) {
                rs.next();assertEquals(0,rs.getInt(1));
            }
            try (Connection c=connection();Statement s=c.createStatement();
                 var rs=s.executeQuery("select quantite_restante from lot where id="+secondLot)) {
                rs.next();assertEquals(1,rs.getInt(1));
            }
        }
    }

    @Test
    void clientPaymentSettlesOldestSaleFirstAndIsIdempotent() throws Exception {
        long client, oldest, newest;
        try (Connection c=connection(); Statement s=c.createStatement()) {
            try (var rs=s.executeQuery("insert into client(nom) values ('Client paiement FIFO') returning id")) {
                rs.next();client=rs.getLong(1);
            }
            try (var rs=s.executeQuery("""
                insert into vente(identifiant_unique,date_vente,client_id,total,remise,statut)
                values ('41000000-0000-4000-8000-000000000001',now()-interval '2 days',%d,20000,0,'NON_PAYEE') returning id
                """.formatted(client))) { rs.next();oldest=rs.getLong(1); }
            try (var rs=s.executeQuery("""
                insert into vente(identifiant_unique,date_vente,client_id,total,remise,statut)
                values ('41000000-0000-4000-8000-000000000002',now()-interval '1 day',%d,15000,0,'NON_PAYEE') returning id
                """.formatted(client))) { rs.next();newest=rs.getLong(1); }
        }
        try(var context=new org.springframework.boot.builder.SpringApplicationBuilder(GymSupplyApplication.class)
            .web(org.springframework.boot.WebApplicationType.NONE)
            .run("--spring.datasource.url="+jdbcUrl(),"--spring.datasource.username="+POSTGRES.getUsername(),
                "--spring.datasource.password="+POSTGRES.getPassword())) {
            var service=context.getBean(ManagementService.class);
            String request="42000000-0000-4000-8000-000000000001";
            var result=service.encaisser(client,Map.of("identifiant_unique",request,"montant",30000,"mode","ESPECES"));
            assertEquals(30000L,((Number)result.get("montant")).longValue());
            assertEquals(Boolean.TRUE,service.encaisser(client,Map.of("identifiant_unique",request,"montant",30000,"mode","ESPECES")).get("deja_enregistre"));
            try (Connection c=connection();Statement s=c.createStatement();
                 var rs=s.executeQuery("select vente_id,sum(montant) from paiement where type='ENCAISSEMENT' and vente_id in ("+oldest+","+newest+") group by vente_id")) {
                var paid=new java.util.HashMap<Long,Long>();
                while(rs.next())paid.put(rs.getLong(1),rs.getLong(2));
                assertEquals(20000L,paid.get(oldest));
                assertEquals(10000L,paid.get(newest));
            }
            try (Connection c=connection();Statement s=c.createStatement();
                 var rs=s.executeQuery("select statut from vente where id="+oldest)) {
                assertTrue(rs.next());assertEquals("PAYEE",rs.getString(1));
            }
        }
    }
}
