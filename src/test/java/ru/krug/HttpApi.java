package ru.krug;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import static org.junit.jupiter.api.Assertions.*;

final class HttpApi implements AutoCloseable {
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(3)).build();
    private final ObjectMapper mapper = new ObjectMapper();
    private final String base;

    HttpApi(int port) {
        base = "http://127.0.0.1:" + port + "/api/v1";
    }

    Result call(String method, String path, String body, String... headers) {
        var request = HttpRequest.newBuilder(URI.create(base + path)).timeout(Duration.ofSeconds(15));
        for (String header : headers) {
            request.header("X-User-Id", header);
        }
        if (body == null) {
            request.method(method, HttpRequest.BodyPublishers.noBody());
        } else {
            request.header("Content-Type", "application/json").method(method, HttpRequest.BodyPublishers.ofString(body));
        }
        try {
            var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 204) {
                assertEquals("", response.body());
                return new Result(204, null);
            }
            assertTrue(response.headers().firstValue("Content-Type").orElse("").startsWith("application/json"),
                    response::body);
            if (response.statusCode() == 401) {
                assertEquals("TestUser realm=\"local\"", response.headers().firstValue("WWW-Authenticate").orElseThrow());
            }
            return new Result(response.statusCode(), mapper.readTree(response.body()));
        } catch (IOException e) {
            throw new AssertionError("Не удалось получить ответ API", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AssertionError(e);
        }
    }

    Result get(int user, String path) {
        return call("GET", "/me" + path, null, String.valueOf(user));
    }

    Result register(String login, String code) {
        var body = mapper.createObjectNode().put("login", login);
        if (code != null) {
            body.put("referralCode", code);
        }
        return call("POST", "/users", body.toString());
    }

    Result send(int sender, int recipient) {
        return call("POST", "/friend-requests", "{\"recipientId\":" + recipient + "}", String.valueOf(sender));
    }

    Result incoming(int user) {
        return get(user, "/friend-requests/incoming");
    }

    Result outgoing(int user) {
        return get(user, "/friend-requests/outgoing");
    }

    Result decide(int user, int id, String action) {
        return call("POST", "/friend-requests/" + id + "/" + action, null, String.valueOf(user));
    }

    Result remove(int user, int friend) {
        return call("DELETE", "/me/friends/" + friend, null, String.valueOf(user));
    }

    void assertFriends(int user, int... friends) {
        var list = get(user, "/friends").items(friends.length);
        for (int i = 0; i < friends.length; i++) {
            assertEquals(2, list.get(i).size());
            assertEquals(friends[i], list.get(i).required("id").intValue());
            assertEquals("user" + friends[i], list.get(i).required("login").textValue());
        }
    }

    @Override
    public void close() {
        http.close();
    }

    record Result(int status, JsonNode json) {
        JsonNode ok() {
            assertEquals(200, status, this::toString);
            return json;
        }

        JsonNode items(int size) {
            JsonNode body = ok();
            assertEquals(2, body.size());
            assertEquals(size, body.required("total").intValue(), this::toString);
            JsonNode items = body.required("items");
            assertTrue(items.isArray());
            assertEquals(size, items.size());
            return items;
        }

        void error(int expected, String code) {
            assertEquals(expected, status, this::toString);
            assertEquals(2, json.size());
            assertEquals(code, json.required("code").textValue());
            assertFalse(json.required("message").textValue().isBlank());
        }
    }
}
