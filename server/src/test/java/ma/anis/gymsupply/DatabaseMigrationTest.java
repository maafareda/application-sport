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
}
