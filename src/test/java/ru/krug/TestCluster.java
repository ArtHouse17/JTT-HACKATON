package ru.krug;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import ru.krug.db.DatabaseConfig;

import java.io.IOException;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;

final class TestCluster implements AutoCloseable {
    private final EmbeddedPostgres postgres;

    TestCluster(Path data) throws IOException {
        postgres = EmbeddedPostgres.builder()
                .setDataDirectory(data)
                .setCleanDataDirectory(false)
                .setServerConfig("listen_addresses", "127.0.0.1")
                .setServerConfig("log_min_messages", "fatal")
                .start();
    }

    void createRoles() throws SQLException {
        execute("CREATE ROLE krug_app LOGIN");
        execute("CREATE ROLE krug_migrator LOGIN");
        execute("GRANT CREATE ON SCHEMA public TO krug_migrator");
    }

    DatabaseConfig config(boolean demo) {
        String url = "jdbc:postgresql://127.0.0.1:" + postgres.getPort() + "/postgres";
        return new DatabaseConfig(url, "krug_app", "", "krug_migrator", "", demo);
    }

    Connection admin() throws SQLException {
        return postgres.getPostgresDatabase().getConnection();
    }

    void execute(String sql) throws SQLException {
        try (Connection connection = admin(); var statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }

    String value(String sql) throws SQLException {
        try (Connection connection = admin(); var statement = connection.createStatement();
             var rows = statement.executeQuery(sql)) {
            if (!rows.next()) {
                throw new AssertionError("Пустой результат запроса " + sql);
            }
            return rows.getString(1);
        }
    }

    @Override
    public void close() throws IOException {
        postgres.close();
    }
}
