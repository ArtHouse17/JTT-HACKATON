package ru.krug;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.file.Path;
import java.time.Duration;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;

class PersistenceIT {
    @Test
    void packagedJarSurvivesServiceAndDatabaseRestarts(@TempDir Path data) throws Exception {
        Snapshot snapshot;
        try (var postgres = new TestCluster(data)) {
            postgres.createRoles();
            try (var first = new RunningJar(postgres, true)) {
                var api = first.api;
                var invited = api.register("user6", "DEMO0001").ok();
                var request = api.send(2, 3).ok();
                assertEquals(request, api.send(2, 3).ok());
                int id = request.get("id").intValue();
                var accepted = api.decide(3, id, "accept").ok();
                assertEquals(accepted, api.decide(3, id, "accept").ok());
                var pending = api.send(4, 5).ok();
                snapshot = new Snapshot(invited, accepted, pending);
                snapshot.check(api);
            }
            try (var restarted = new RunningJar(postgres, true)) {
                snapshot.check(restarted.api);
            }
        }
        try (var postgres = new TestCluster(data); var restarted = new RunningJar(postgres, false)) {
            snapshot.check(restarted.api);
            assertEquals("6", postgres.value("SELECT count(*) FROM users"));
            assertEquals("2", postgres.value("SELECT count(*) FROM friend_requests"));
            assertEquals("1", postgres.value("SELECT count(*) FROM databasechangelog WHERE id = '006-demo'"));
        }
    }

    private record Snapshot(JsonNode invited, JsonNode accepted, JsonNode pending) {
        void check(HttpApi api) {
            assertEquals("DEMO0001", api.get(1, "").ok().get("referralCode").textValue());
            assertEquals(invited, api.get(invited.get("id").intValue(), "").ok());
            assertEquals(invited.get("id"), api.get(1, "/referrals").items(1).get(0).get("id"));
            assertEquals(accepted, api.outgoing(2).items(1).get(0));
            assertEquals(pending, api.incoming(5).items(1).get(0));
            api.assertFriends(2, 3);
            api.assertFriends(3, 2);
        }
    }

    private static final class RunningJar implements AutoCloseable {
        private final Process process;
        private final HttpApi api;

        RunningJar(TestCluster postgres, boolean demo) throws Exception {
            var host = InetAddress.getByName("127.0.0.1");
            int port;
            try (var socket = new ServerSocket(0, 1, host)) {
                port = socket.getLocalPort();
            }
            var config = postgres.config(demo);
            var java = Path.of(System.getProperty("java.home"), "bin", "java");
            var builder = new ProcessBuilder(java.toString(), "-jar", "target/krug.jar")
                    .redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.appendTo(
                            Path.of("target", "persistence.log").toFile()));
            var env = builder.environment();
            env.put("DB_URL", config.url());
            env.put("DB_USER", config.user());
            env.put("DB_PASSWORD", "test");
            env.put("MIGRATION_DB_USER", config.migrationUser());
            env.put("MIGRATION_DB_PASSWORD", "test");
            env.put("DEMO_SEED", String.valueOf(demo));
            env.put("HTTP_HOST", host.getHostAddress());
            env.put("HTTP_PORT", String.valueOf(port));
            process = builder.start();
            api = new HttpApi(port);
            try {
                long end = System.nanoTime() + Duration.ofSeconds(30).toNanos();
                while (process.isAlive() && System.nanoTime() < end) {
                    try (var ignored = new Socket(host, port)) {
                        return;
                    } catch (IOException e) {
                        Thread.sleep(100);
                    }
                }
            } catch (Exception e) {
                close();
                throw e;
            }
            close();
            fail("Сервис не запустился. Подробности в target/persistence.log");
        }

        @Override
        public void close() throws InterruptedException {
            api.close();
            process.destroy();
            if (!process.waitFor(5, TimeUnit.SECONDS)) {
                process.destroyForcibly().waitFor();
            }
        }
    }
}
