package ru.krug.http;

import io.javalin.Javalin;
import io.javalin.config.JavalinConfig;
import io.javalin.http.Context;
import io.javalin.http.Handler;
import io.javalin.http.staticfiles.Location;
import ru.krug.friends.FriendRequest.Status;
import ru.krug.friends.FriendService;
import ru.krug.users.Profile;
import ru.krug.users.UserService;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Objects;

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
        byte[] contract = contract();
        return Javalin.create(config -> {
            config.startup.showJavalinBanner = false;
            Responses.configure(config);
            addClient(config);
            var routes = config.routes;
            routes.get("/openapi.yaml", ctx -> ctx.contentType("application/yaml; charset=utf-8").result(contract));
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

    private static void addClient(JavalinConfig config) {
        try (var stream = Api.class.getResourceAsStream("/web/index.html")) {
            if (stream == null) {
                return;
            }
            String html = new String(stream.readAllBytes(), StandardCharsets.UTF_8);
            config.staticFiles.add("/web", Location.CLASSPATH);
            for (String route : List.of("/", "/join", "/session", "/friends", "/referrals",
                    "/requests", "/requests/incoming", "/requests/outgoing")) {
                config.routes.get(route, ctx -> ctx.html(html));
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Не удалось прочитать страницу приложения.", e);
        }
    }

    private static byte[] contract() {
        try (var stream = Api.class.getResourceAsStream("/openapi.yaml")) {
            return Objects.requireNonNull(stream, "В сборке нет openapi.yaml").readAllBytes();
        } catch (IOException e) {
            throw new UncheckedIOException("Не удалось прочитать описание API.", e);
        }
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
