package ru.krug;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class FriendApiTest extends ApiTestBase {
    @Test
    void repeatedAndReverseRequestsLeaveOnlyOnePending() throws Exception {
        var request = api.send(2, 3).ok();
        assertTrue(request.required("id").intValue() > 0);
        assertEquals("pending", request.required("status").textValue());
        assertFalse(request.required("friendshipActive").booleanValue());
        assertEquals(2, request.required("senderId").intValue());
        assertEquals("user2", request.required("senderLogin").textValue());
        assertEquals(3, request.required("recipientId").intValue());
        assertEquals("user3", request.required("recipientLogin").textValue());
        assertEquals(request, api.send(2, 3).ok());
        api.send(3, 2).error(409, "INCOMING_PENDING");
        assertEquals(request, api.incoming(3).items(1).get(0));
        api.incoming(2).items(0);
        assertEquals("1", pg.value("SELECT count(*) FROM friend_requests"));
        assertEquals("1", pg.value("""
                SELECT count(*) FROM friend_requests
                WHERE status = 'pending' AND NOT friendship_active AND closed_at IS NULL
                """));
    }

    @Test
    void incomingOnlyForCurrentUserNewestFirst() {
        var first = api.send(2, 3).ok();
        var second = api.send(1, 3).ok();
        var items = api.incoming(3).items(2);
        assertEquals(second, items.get(0));
        assertEquals(first, items.get(1));
        api.get(4, "/friend-requests/incoming?userId=3").items(0);
    }

    @Test
    void invalidRecipientAndSpoofingDoNotCreateRequests() throws Exception {
        api.send(2, 2).error(400, "SELF_REQUEST");
        api.send(2, 999).error(404, "USER_NOT_FOUND");
        for (String value : List.of("0", "-1", "true", "1.5", "1.0", "\"3\"", "null", "2147483648")) {
            api.call("POST", "/friend-requests", "{\"recipientId\":" + value + "}", "2")
                    .error(400, "INVALID_ID");
        }
        for (String field : List.of("\"senderId\":1", "\"friendshipActive\":true", "\"status\":\"accepted\"")) {
            api.call("POST", "/friend-requests", "{\"recipientId\":3," + field + "}", "2")
                    .error(400, "INVALID_BODY");
        }
        assertEquals("0", pg.value("SELECT count(*) FROM friend_requests"));
    }

    @Test
    void onlyRecipientCanAcceptAndAcceptanceIsFinal() throws Exception {
        int id = api.send(2, 3).ok().get("id").intValue();
        for (int other : new int[]{2, 4}) {
            api.decide(other, id, "accept").error(403, "FORBIDDEN");
            api.decide(other, id, "reject").error(403, "FORBIDDEN");
        }
        api.incoming(3).items(1);
        api.assertFriends(2);
        api.assertFriends(3);
        var accepted = api.decide(3, id, "accept").ok();
        assertEquals("accepted", accepted.get("status").textValue());
        assertTrue(accepted.get("friendshipActive").booleanValue());
        String closed = pg.value("SELECT closed_at FROM friend_requests");
        assertNotNull(closed);
        assertEquals(accepted, api.decide(3, id, "accept").ok());
        assertEquals(closed, pg.value("SELECT closed_at FROM friend_requests"));
        api.decide(4, id, "accept").error(403, "FORBIDDEN");
        api.decide(3, id, "reject").error(409, "REQUEST_CLOSED");
        api.send(2, 3).error(409, "ALREADY_FRIENDS");
        api.send(3, 2).error(409, "ALREADY_FRIENDS");
        api.incoming(3).items(0);
        assertEquals(204, api.remove(4, 3).status());
        for (int i = 0; i < 2; i++) {
            api.assertFriends(2, 3);
            api.assertFriends(3, 2);
        }
        assertEquals("1", pg.value("SELECT count(*) FROM friend_requests WHERE friendship_active"));
    }

    @Test
    void rejectionKeepsHistoryAndAllowsNewAttempt() throws Exception {
        int id = api.send(2, 3).ok().get("id").intValue();
        var rejected = api.decide(3, id, "reject").ok();
        assertEquals("rejected", rejected.get("status").textValue());
        assertFalse(rejected.get("friendshipActive").booleanValue());
        String closed = pg.value("SELECT closed_at FROM friend_requests");
        assertNotNull(closed);
        assertEquals(rejected, api.decide(3, id, "reject").ok());
        assertEquals(closed, pg.value("SELECT closed_at FROM friend_requests"));
        api.decide(3, id, "accept").error(409, "REQUEST_CLOSED");
        api.assertFriends(2);
        api.assertFriends(3);
        api.incoming(3).items(0);
        int next = api.send(2, 3).ok().get("id").intValue();
        assertNotEquals(id, next);
        assertEquals(next, api.incoming(3).items(1).get(0).get("id").intValue());
        assertEquals("2", pg.value("SELECT count(*) FROM friend_requests"));
    }

    @Test
    void removalPreservesInvitationAndDoesNotReviveOldFriendship() throws Exception {
        api.register("user6", "DEMO0001").ok();
        api.assertFriends(1);
        api.assertFriends(6);
        int old = api.send(1, 6).ok().get("id").intValue();
        api.decide(6, old, "accept").ok();
        api.assertFriends(6, 1);
        assertEquals(204, api.remove(6, 1).status());
        assertEquals(204, api.remove(6, 1).status());
        var replay = api.decide(6, old, "accept").ok();
        assertEquals("accepted", replay.get("status").textValue());
        assertFalse(replay.get("friendshipActive").booleanValue());
        api.assertFriends(6);
        api.assertFriends(1);
        assertEquals(6, api.get(1, "/referrals").items(1).get(0).get("id").intValue());
        assertEquals(1, api.get(6, "").ok().get("invitedById").intValue());

        int next = api.send(6, 1).ok().get("id").intValue();
        assertNotEquals(old, next);
        assertEquals(replay, api.decide(6, old, "accept").ok());
        api.incoming(1).items(1);
        api.decide(1, next, "accept").ok();
        assertEquals(replay, api.decide(6, old, "accept").ok());
        api.assertFriends(1, 6);
        api.assertFriends(6, 1);
        assertEquals(204, api.remove(6, 1).status());
        assertEquals("2", pg.value("SELECT count(*) FROM friend_requests WHERE status='accepted' AND NOT friendship_active"));
        assertEquals("1", pg.value("SELECT invited_by_id FROM users WHERE id=6"));
    }

    @Test
    void checksPathAndEmptyBodyBeforeLookingUpTarget() {
        api.remove(1, 1).error(400, "SELF_FRIEND");
        api.remove(1, 999).error(404, "USER_NOT_FOUND");
        assertEquals(204, api.remove(1, 2).status());
        api.decide(1, 999, "accept").error(404, "REQUEST_NOT_FOUND");
        for (String id : List.of("0", "-1", "01", "abc", "2147483648")) {
            api.call("DELETE", "/me/friends/" + id, null, "1").error(400, "INVALID_ID");
            api.call("POST", "/friend-requests/" + id + "/reject", null, "1").error(400, "INVALID_ID");
        }
        api.call("POST", "/friend-requests/1/accept", "{}", "1").error(400, "INVALID_BODY");
    }
}
