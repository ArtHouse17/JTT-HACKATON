package ru.krug;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AccessAndRollbackTest extends ApiTestBase {
    @Test
    void everyProtectedRouteChecksIdentityBeforeInput() throws Exception {
        var paths = List.of(
                "GET /me", "GET /me/referrals", "GET /me/friends",
                "GET /me/friend-requests/incoming", "GET /me/friend-requests/outgoing",
                "POST /friend-requests", "POST /friend-requests/1/accept",
                "POST /friend-requests/1/reject", "POST /friend-requests/1/cancel",
                "DELETE /me/friends/2");
        for (String operation : paths) {
            String[] parts = operation.split(" ");
            String body = parts[0].equals("POST") ? "{" : null;
            for (String[] ids : List.of(new String[0], new String[]{"abc"}, new String[]{"0"},
                    new String[]{"03"}, new String[]{"2147483648"}, new String[]{"999"},
                    new String[]{"2", "3"}, new String[]{"2", "2"})) {
                api.call(parts[0], parts[1], body, ids).error(401, "UNAUTHENTICATED");
            }
        }
        assertEquals("0", pg.value("SELECT count(*) FROM friend_requests"));
    }

    @Test
    void queryParametersCannotImpersonateAnotherUser() {
        api.register("user6", "DEMO0001").ok();
        int id = api.send(2, 3).ok().get("id").intValue();
        api.decide(3, id, "accept").ok();
        api.send(1, 2).ok();
        assertEquals(4, api.get(4, "?userId=1").ok().get("id").intValue());
        api.get(4, "/friends?userId=2").items(0);
        api.get(4, "/referrals?userId=1").items(0);
        api.get(4, "/friend-requests/incoming?userId=2").items(0);
        api.get(4, "/friend-requests/outgoing?userId=1").items(0);
        api.call("GET", "/users/2/friends", null, "4").error(404, "ROUTE_NOT_FOUND");
        assertEquals(2, api.get(2, "").ok().get("id").intValue());
        assertEquals(3, api.get(3, "").ok().get("id").intValue());
    }

    @Test
    void unavailableDatabaseDoesNotLookLikeAnEmptyList() throws Exception {
        pg.execute("ALTER ROLE krug_app NOLOGIN");
        try {
            pg.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = 'krug_app'");
            api.get(1, "/friends").error(503, "SERVICE_UNAVAILABLE");
        } finally {
            pg.execute("ALTER ROLE krug_app LOGIN");
        }
        api.get(1, "/friends").items(0);
    }

    @Test
    void failedCommitLeavesNoUserAndNoDecision() throws Exception {
        int id = api.send(2, 3).ok().get("id").intValue();
        pg.execute("""
                CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    RAISE EXCEPTION 'Тестовый отказ перед фиксацией';
                END
                $$;
                CREATE CONSTRAINT TRIGGER fail_registration AFTER INSERT ON users
                  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_commit();
                CREATE CONSTRAINT TRIGGER fail_acceptance AFTER UPDATE ON friend_requests
                  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION fail_commit();
                """);
        try {
            api.register("user6", "DEMO0001").error(500, "INTERNAL_ERROR");
            api.decide(3, id, "accept").error(500, "INTERNAL_ERROR");
            assertEquals("5", pg.value("SELECT count(*) FROM users"));
            assertEquals("1", pg.value("""
                    SELECT count(*) FROM friend_requests
                    WHERE status = 'pending' AND closed_at IS NULL AND NOT friendship_active
                    """));
            api.get(1, "/referrals").items(0);
            api.incoming(3).items(1);
            api.assertFriends(2);
            api.assertFriends(3);
        } finally {
            pg.execute("DROP FUNCTION fail_commit() CASCADE");
        }
        api.register("user6", "DEMO0001").ok();
        api.decide(3, id, "accept").ok();
    }
}
