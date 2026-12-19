package ru.krug;

import io.javalin.Javalin;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import ru.krug.db.Database;
import ru.krug.friends.FriendService;
import ru.krug.http.Api;
import ru.krug.users.ReferralCodes;
import ru.krug.users.UserService;

import java.nio.file.Path;
import java.util.function.Supplier;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
abstract class ApiTestBase {
    private final ReferralCodes random = new ReferralCodes();
    private volatile Supplier<String> codes = random;
    private Database database;
    private Javalin server;
    TestCluster pg;
    HttpApi api;

    @BeforeAll
    void start(@TempDir Path directory) throws Exception {
        pg = new TestCluster(directory);
        pg.createRoles();
        database = new Database(pg.config(true));
        var users = new UserService(database, () -> codes.get());
        server = new Api(users, new FriendService(database)).server().start("127.0.0.1", 0);
        api = new HttpApi(server.port());
    }

    @BeforeEach
    void restoreDemo() throws Exception {
        codes = random;
        pg.execute("TRUNCATE friend_requests RESTART IDENTITY");
        pg.execute("DELETE FROM users WHERE id > 5");
        pg.execute("ALTER TABLE users ALTER COLUMN id RESTART WITH 6");
    }

    int serverPort() {
        return server.port();
    }

    void useCodes(Supplier<String> generator) {
        codes = generator;
    }

    @AfterAll
    void stop() throws Exception {
        if (api != null) {
            api.close();
        }
        if (server != null) {
            server.stop();
        }
        if (database != null) {
            database.close();
        }
        if (pg != null) {
            pg.close();
        }
    }
}
