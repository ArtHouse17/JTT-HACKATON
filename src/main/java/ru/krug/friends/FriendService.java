package ru.krug.friends;

import ru.krug.db.Database;
import ru.krug.db.Sql;
import ru.krug.friends.FriendRequest.Status;
import ru.krug.users.UserSummary;

import java.sql.SQLException;
import java.util.List;

import static ru.krug.Problem.*;

public final class FriendService {
    private final Database database;

    public FriendService(Database database) {
        this.database = database;
    }

    public FriendRequest send(int sender, int recipient) throws SQLException {
        if (sender == recipient) {
            throw SELF_REQUEST.error();
        }
        return database.transaction(connection -> {
            var requests = new FriendRepository(new Sql(connection));
            requests.lockPair(sender, recipient);
            var current = requests.current(sender, recipient);
            if (current.isEmpty()) {
                var id = requests.insert(sender, recipient);
                if (id.isPresent()) {
                    return requests.find(id.get()).orElseThrow();
                }
                current = requests.current(sender, recipient);
            }
            var request = current.orElseThrow();
            if (request.friendshipActive()) {
                throw ALREADY_FRIENDS.error();
            }
            if (request.senderId() != sender) {
                throw INCOMING_PENDING.error();
            }
            return request;
        });
    }

    public List<FriendRequest> incoming(int recipient) throws SQLException {
        return database.transaction(connection -> new FriendRepository(new Sql(connection)).incoming(recipient));
    }

    public List<FriendRequest> outgoing(int sender) throws SQLException {
        return database.transaction(connection -> new FriendRepository(new Sql(connection)).outgoing(sender));
    }

    public FriendRequest decide(int actor, int id, Status decision) throws SQLException {
        return database.transaction(connection -> {
            var requests = new FriendRepository(new Sql(connection));
            var request = requests.find(id).orElseThrow(REQUEST_NOT_FOUND::error);
            int authorized = switch (decision) {
                case ACCEPTED, REJECTED -> request.recipientId();
                case CANCELLED -> request.senderId();
                case PENDING -> throw new IllegalArgumentException("Недопустимое решение по заявке.");
            };
            if (authorized != actor) {
                throw FORBIDDEN.error();
            }
            requests.lockPair(request.senderId(), request.recipientId());
            var current = requests.find(id).orElseThrow(REQUEST_NOT_FOUND::error);
            if (current.status() == decision) {
                return current;
            }
            if (current.status() != Status.PENDING) {
                throw REQUEST_CLOSED.error();
            }
            requests.close(id, decision);
            return requests.find(id).orElseThrow();
        });
    }

    public List<UserSummary> friends(int user) throws SQLException {
        return database.transaction(connection -> new FriendRepository(new Sql(connection)).friends(user));
    }

    public void remove(int user, int friend) throws SQLException {
        if (user == friend) {
            throw SELF_FRIEND.error();
        }
        database.transaction(connection -> {
            var requests = new FriendRepository(new Sql(connection));
            requests.lockPair(user, friend);
            requests.deactivate(user, friend);
            return null;
        });
    }
}
