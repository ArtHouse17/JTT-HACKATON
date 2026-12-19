package ru.krug;

import org.junit.jupiter.api.RepeatedTest;

import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.*;

class ConcurrencyTest extends ApiTestBase {
    private List<HttpApi.Result> race(Function<HttpApi, HttpApi.Result> first,
                                      Function<HttpApi, HttpApi.Result> second) throws Exception {
        var barrier = new CyclicBarrier(2);
        try (var other = new HttpApi(serverPort()); var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var left = executor.submit(() -> {
                barrier.await(5, TimeUnit.SECONDS);
                return first.apply(api);
            });
            var right = executor.submit(() -> {
                barrier.await(5, TimeUnit.SECONDS);
                return second.apply(other);
            });
            return List.of(left.get(20, TimeUnit.SECONDS), right.get(20, TimeUnit.SECONDS));
        }
    }

    private static HttpApi.Result winner(List<HttpApi.Result> pair, String conflict) {
        var first = pair.get(0);
        var second = pair.get(1);
        var winner = first.status() == 200 ? first : second;
        var loser = first.status() == 200 ? second : first;
        winner.ok();
        loser.error(409, conflict);
        return winner;
    }

    @RepeatedTest(3)
    void oppositeRequestsHaveOneWinner() throws Exception {
        var results = race(client -> client.send(2, 3), client -> client.send(3, 2));
        var request = winner(results, "INCOMING_PENDING").ok();
        assertEquals("pending", request.get("status").textValue());
        assertEquals(request, api.incoming(request.get("recipientId").intValue()).items(1).get(0));
        assertEquals("1", pg.value("SELECT count(*) FROM friend_requests"));
    }

    @RepeatedTest(3)
    void sameDirectionReturnsIdenticalRequests() throws Exception {
        var results = race(client -> client.send(2, 3), client -> client.send(2, 3));
        assertEquals(results.getFirst().ok(), results.getLast().ok());
        assertEquals("1", pg.value("SELECT count(*) FROM friend_requests WHERE status = 'pending'"));
    }

    @RepeatedTest(3)
    void doubleAcceptanceCreatesOneFriendship() throws Exception {
        int id = api.send(2, 3).ok().get("id").intValue();
        var results = race(client -> client.decide(3, id, "accept"), client -> client.decide(3, id, "accept"));
        assertEquals(results.getFirst().ok(), results.getLast().ok());
        assertTrue(results.getFirst().ok().get("friendshipActive").booleanValue());
        api.assertFriends(2, 3);
        api.assertFriends(3, 2);
        assertEquals("1", pg.value("SELECT count(*) FROM friend_requests WHERE friendship_active AND closed_at IS NOT NULL"));
    }

    @RepeatedTest(3)
    void acceptRacesWithCancellationOrRejection() throws Exception {
        for (String action : List.of("cancel", "reject")) {
            int sender = action.equals("cancel") ? 2 : 4;
            int actor = action.equals("cancel") ? sender : 3;
            int id = api.send(sender, 3).ok().get("id").intValue();
            var results = race(client -> client.decide(3, id, "accept"), client -> client.decide(actor, id, action));
            var request = winner(results, "REQUEST_CLOSED").ok();
            assertEquals(request, api.outgoing(sender).items(1).get(0));
            boolean accepted = request.get("status").textValue().equals("accepted");
            assertEquals(accepted, request.get("friendshipActive").booleanValue());
            api.assertFriends(sender, accepted ? new int[]{3} : new int[0]);
        }
        assertEquals("2", pg.value("SELECT count(*) FROM friend_requests WHERE closed_at IS NOT NULL"));
        api.incoming(3).items(0);
    }

    @RepeatedTest(3)
    void loginCollisionKeepsExactlyOneInviter() throws Exception {
        var results = race(client -> client.register("newUser", "DEMO0001"),
                client -> client.register("NEWUSER", "DEMO0002"));
        var user = winner(results, "LOGIN_TAKEN").ok();
        int inviter = results.getFirst().status() == 200 ? 1 : 2;
        assertEquals(inviter, user.get("invitedById").intValue());
        assertEquals(inviter == 1 ? "newUser" : "NEWUSER", user.get("login").textValue());
        assertEquals("6", pg.value("SELECT count(*) FROM users"));
        assertEquals(String.valueOf(inviter), pg.value("SELECT invited_by_id FROM users WHERE id > 5"));
        api.get(inviter, "/referrals").items(1);
        api.get(3 - inviter, "/referrals").items(0);
    }

    @RepeatedTest(3)
    void acceptanceAndRemovalHaveSymmetricOutcome() throws Exception {
        int id = api.send(2, 3).ok().get("id").intValue();
        var results = race(client -> client.decide(3, id, "accept"), client -> client.remove(2, 3));
        assertEquals("accepted", results.getFirst().ok().get("status").textValue());
        assertEquals(204, results.getLast().status());
        assertEquals("1", pg.value("SELECT count(*) FROM friend_requests WHERE status = 'accepted'"));
        boolean active = api.outgoing(2).items(1).get(0).get("friendshipActive").booleanValue();
        api.assertFriends(2, active ? new int[]{3} : new int[0]);
        api.assertFriends(3, active ? new int[]{2} : new int[0]);
    }
}
