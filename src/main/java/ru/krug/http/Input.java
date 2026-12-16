package ru.krug.http;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.javalin.http.Context;
import ru.krug.Problem;

import java.io.IOException;
import java.util.Set;

import static ru.krug.Problem.*;

final class Input {
    private static final ObjectMapper JSON = new ObjectMapper().enable(
            DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY, DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    private static final int LIMIT = 16 * 1024;

    private Input() {
    }

    static int userId(Context context) {
        var headers = context.req().getHeaders("X-User-Id");
        if (!headers.hasMoreElements()) {
            throw UNAUTHENTICATED.error();
        }
        String value = headers.nextElement();
        if (headers.hasMoreElements()) {
            throw UNAUTHENTICATED.error();
        }
        return id(value, UNAUTHENTICATED);
    }

    private static int id(String value, Problem error) {
        if (!value.matches("[1-9][0-9]{0,9}")) {
            throw error.error();
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            throw error.error();
        }
    }

    static Registration registration(Context context) {
        var body = object(context, "login", Set.of("login", "referralCode"));
        var refs = context.queryParams("ref");
        if (refs.size() > 1 || (!refs.isEmpty() && body.has("referralCode"))) {
            throw INVALID_BODY.error();
        }
        if (body.has("referralCode") && !body.get("referralCode").isTextual()) {
            throw INVALID_REFERRAL_CODE.error();
        }
        String code = refs.isEmpty() ? body.path("referralCode").textValue() : refs.getFirst();
        return new Registration(body.get("login").textValue(), code);
    }

    static int target(Context context, String param) {
        try {
            if (context.bodyInputStream().read() != -1) {
                throw INVALID_BODY.error();
            }
        } catch (IOException e) {
            throw INVALID_BODY.error();
        }
        return id(context.pathParam(param), INVALID_ID);
    }

    static int recipient(Context context) {
        JsonNode value = object(context, "recipientId", Set.of("recipientId")).get("recipientId");
        if (!value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() <= 0) {
            throw INVALID_ID.error();
        }
        return value.intValue();
    }

    private static JsonNode object(Context context, String required, Set<String> fields) {
        try {
            byte[] bytes = context.bodyInputStream().readNBytes(LIMIT + 1);
            if (bytes.length > LIMIT) {
                throw INVALID_BODY.error();
            }
            JsonNode body = JSON.readTree(bytes);
            if (!body.isObject() || !body.has(required)
                    || body.properties().stream().anyMatch(field -> !fields.contains(field.getKey()))) {
                throw INVALID_BODY.error();
            }
            return body;
        } catch (IOException e) {
            throw INVALID_BODY.error();
        }
    }

    record Registration(String login, String code) {
    }
}
