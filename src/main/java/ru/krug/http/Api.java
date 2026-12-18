package ru.krug.http;

import io.javalin.Javalin;
import io.javalin.http.Context;
import io.javalin.http.Handler;
import ru.krug.friends.FriendRequest.Status;
import ru.krug.friends.FriendService;
import ru.krug.users.Profile;
import ru.krug.users.UserService;

public final class Api {
    private static final String BASE = "/api/v1";
    private static final String REQUEST = BASE + "/friend-requests/{requestId}";
    private final UserService users;
    private final FriendService friends;

    public Api(UserService users, FriendService friends) {
        this.users = users;
        this.friends = friends;
    }

    public Javalin server() {
        return Javalin.create(config -> {
            config.startup.showJavalinBanner = false;
            Responses.configure(config);
            var routes = config.routes;
            routes.post(BASE + "/users", ctx -> {
                var input = Input.registration(ctx);
                ctx.json(users.register(input.login(), input.code()));
            });
            routes.get(BASE + "/me", asUser((ctx, me) -> ctx.json(me)));
            routes.get(BASE + "/me/referrals", asUser((ctx, me) ->
                    Responses.list(ctx, users.referrals(me.id()))));
            routes.post(BASE + "/friend-requests", asUser((ctx, me) ->
                    ctx.json(friends.send(me.id(), Input.recipient(ctx)))));
            routes.get(BASE + "/me/friend-requests/incoming", asUser((ctx, me) ->
                    Responses.list(ctx, friends.incoming(me.id()))));
            routes.get(BASE + "/me/friend-requests/outgoing", asUser((ctx, me) ->
                    Responses.list(ctx, friends.outgoing(me.id()))));
            routes.post(REQUEST + "/accept", decision(Status.ACCEPTED));
            routes.post(REQUEST + "/reject", decision(Status.REJECTED));
            routes.post(REQUEST + "/cancel", decision(Status.CANCELLED));
            routes.get(BASE + "/me/friends", asUser((ctx, me) ->
                    Responses.list(ctx, friends.friends(me.id()))));
            routes.delete(BASE + "/me/friends/{friendId}", asUser((ctx, me) -> {
                friends.remove(me.id(), Input.target(ctx, "friendId"));
                ctx.status(204);
            }));
        });
    }

    private Handler decision(Status status) {
        return asUser((ctx, me) -> ctx.json(friends.decide(me.id(), Input.target(ctx, "requestId"), status)));
    }

    private Handler asUser(UserAction action) {
        return context -> action.handle(context, users.profile(Input.userId(context)));
    }

    @FunctionalInterface
    private interface UserAction {
        void handle(Context context, Profile me) throws Exception;
    }
}
