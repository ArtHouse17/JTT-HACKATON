package ru.krug;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class UserApiTest extends ApiTestBase {
    @Test
    void publishedContractCoversAllOperationsAndErrors() throws Exception {
        var url = URI.create("http://127.0.0.1:" + serverPort() + "/openapi.yaml");
        try (var client = HttpClient.newHttpClient()) {
            var response = client.send(HttpRequest.newBuilder(url).build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(200, response.statusCode());
            var options = new LoaderOptions();
            options.setAllowDuplicateKeys(false);
            var yaml = new Yaml(new SafeConstructor(options));
            JsonNode spec = new ObjectMapper().valueToTree(yaml.load(response.body()));
            assertEquals("3.0.3", spec.get("openapi").textValue());
            assertEquals(11, spec.get("paths").size());
            assertTrue(spec.at("/paths/~1users/post/security").isArray());
            assertTrue(spec.at("/paths/~1users/post/security").isEmpty());
            assertEquals("X-User-Id", spec.at("/components/securitySchemes/TestUser/name").textValue());
            var codes = spec.at("/components/schemas/Error/properties/code/enum").valueStream()
                    .map(JsonNode::textValue).sorted().toList();
            assertEquals(Arrays.stream(Problem.values()).map(Enum::name).sorted().toList(), codes);
            for (var reference : spec.findValues("$ref")) {
                assertFalse(spec.at(reference.textValue().substring(1)).isMissingNode(), reference::textValue);
            }
        }
    }

    @Test
    void registrationWithoutInvitationAndPermanentCode() throws Exception {
        var first = api.get(1, "").ok();
        assertEquals("DEMO0001", first.required("referralCode").textValue());
        assertEquals(first, api.get(1, "").ok());
        var user = api.register("Mila", null).ok();
        assertEquals("Mila", user.required("login").textValue());
        assertTrue(user.required("invitedById").isNull());
        assertTrue(user.required("invitedByLogin").isNull());
        assertTrue(user.required("referralCode").textValue().matches("[A-Z0-9]{8}"));
        assertEquals(user, api.get(user.required("id").intValue(), "").ok());
        api.register("mILA", null).error(409, "LOGIN_TAKEN");
        api.register("Mila", user.get("referralCode").textValue()).error(409, "LOGIN_TAKEN");
        api.register("Mila", "ZZZZ9999").error(409, "LOGIN_TAKEN");
        assertEquals("6", pg.value("SELECT count(*) FROM users"));
    }

    @Test
    void invitationIncludesOnlyDirectReferrals() throws Exception {
        var user = api.register("user6", "DEMO0001").ok();
        assertEquals(1, user.required("invitedById").intValue());
        assertEquals("user1", user.required("invitedByLogin").textValue());
        assertEquals(user, api.get(6, "").ok());
        assertNotEquals("DEMO0001", user.get("referralCode").textValue());
        var invited = api.get(1, "/referrals").items(1).get(0);
        assertEquals(2, invited.size());
        assertEquals(6, invited.required("id").intValue());
        assertEquals("user6", invited.required("login").textValue());
        api.get(2, "/referrals").items(0);
        var next = api.call("POST", "/users?ref=DEMO0001", "{\"login\":\"user7\"}", "2").ok();
        assertEquals(1, next.get("invitedById").intValue());
        api.register("user8", user.get("referralCode").textValue()).ok();
        var direct = api.get(1, "/referrals").items(2);
        assertEquals(6, direct.get(0).get("id").intValue());
        assertEquals(7, direct.get(1).get("id").intValue());
        api.get(6, "/referrals").items(1);
        assertEquals("0", pg.value("SELECT count(*) FROM friend_requests"));
    }

    @Test
    void unknownCodeDoesNotReserveLogin() throws Exception {
        api.register("user6", "ZZZZ9999").error(400, "UNKNOWN_REFERRAL_CODE");
        assertEquals("5", pg.value("SELECT count(*) FROM users"));
        api.get(1, "/referrals").items(0);
        api.register("user6", "DEMO0001").ok();
        assertEquals("1", pg.value("SELECT invited_by_id FROM users WHERE login = 'user6'"));
    }

    @Test
    void validatesFieldsAndRejectsAmbiguousBodies() {
        for (String login : List.of("", "x".repeat(33), "test user", "Иван", "a-b", "a\n")) {
            api.register(login, null).error(400, "INVALID_LOGIN");
        }
        api.register("X", null).ok();
        api.register("_".repeat(32), null).ok();
        for (String code : List.of("", "DEMO001", "DEMO00001", "demo0001", " DEMO001")) {
            api.register("user6", code).error(400, "INVALID_REFERRAL_CODE");
        }
        for (String value : List.of("null", "12345678", "true")) {
            api.call("POST", "/users", "{\"login\":\"user6\",\"referralCode\":" + value + "}")
                    .error(400, "INVALID_REFERRAL_CODE");
        }
        for (String body : List.of("", "null", "[]", "{}", "{", "{\"login\":\"x\",\"login\":\"y\"}",
                "{\"login\":\"user6\"} {}", "{\"login\":\"user6\",\"invitedById\":1}",
                "{\"login\":\"user6\",\"invitedByLogin\":\"user1\"}", " ".repeat(17000))) {
            api.call("POST", "/users", body).error(400, "INVALID_BODY");
        }
        api.call("POST", "/users?ref=DEMO0002", "{\"login\":\"user6\",\"referralCode\":\"DEMO0001\"}")
                .error(400, "INVALID_BODY");
        api.register("user6", null).ok();
    }

    @Test
    void codeCollisionRetriesAreBounded() throws Exception {
        AtomicInteger count = new AtomicInteger();
        useCodes(() -> count.incrementAndGet() == 1 ? "DEMO0001" : "NEW00001");
        assertEquals("NEW00001", api.register("first", "DEMO0001").ok().get("referralCode").textValue());
        assertEquals(2, count.get());
        count.set(0);
        api.register("second", "DEMO0001").error(503, "SERVICE_UNAVAILABLE");
        assertEquals(5, count.get());
        assertEquals("6", pg.value("SELECT count(*) FROM users"));
        api.get(1, "/referrals").items(1);
    }
}
