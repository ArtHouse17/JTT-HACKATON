package ru.krug.http;

import io.javalin.config.JavalinConfig;
import io.javalin.http.Context;
import io.javalin.http.HttpResponseException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import ru.krug.Problem;

import java.sql.SQLException;
import java.sql.SQLTransientConnectionException;
import java.util.List;
import java.util.UUID;

import static ru.krug.Problem.*;

final class Responses {
    private static final Logger LOG = LoggerFactory.getLogger(Responses.class);

    private Responses() {
    }

    static void configure(JavalinConfig config) {
        config.routes.before(ctx -> {
            String id = UUID.randomUUID().toString();
            ctx.attribute("requestId", id);
            ctx.header("X-Request-Id", id).header("Cache-Control", "no-store");
        });
        config.routes.beforeMatched(ctx -> {
            var endpoint = ctx.endpoints().matchedHttpEndpoint();
            ctx.attribute("route", endpoint == null ? "Статический файл" : endpoint.path);
        });
        config.requestLogger.http((ctx, ms) -> {
            String route = ctx.attribute("route");
            String problem = ctx.attribute("problem");
            LOG.info("Запрос {} {} {} → {}{} за {} мс", ctx.attribute("requestId"), ctx.method(),
                    route == null ? "?" : route, ctx.statusCode(), problem == null ? "" : " " + problem,
                    Math.round(ms));
        });

        config.routes.exception(Problem.Failure.class, (e, ctx) -> error(ctx, e.problem));
        config.routes.exception(HttpResponseException.class, (e, ctx) -> error(ctx, switch (e.getStatus()) {
            case 404, 405 -> ROUTE_NOT_FOUND;
            case 400, 413, 415 -> INVALID_BODY;
            default -> INTERNAL_ERROR;
        }));
        config.routes.exception(SQLException.class, (e, ctx) -> {
            LOG.error("Ошибка БД при запросе {}, SQLSTATE {}", ctx.attribute("requestId"), e.getSQLState());
            String state = e.getSQLState();
            boolean unavailable = e instanceof SQLTransientConnectionException ||
                    state != null && (state.startsWith("08") || state.startsWith("57P0") || state.equals("53300"));
            error(ctx, unavailable ? SERVICE_UNAVAILABLE : INTERNAL_ERROR);
        });
        config.routes.exception(Exception.class, (e, ctx) -> {
            LOG.error("Сбой запроса {} в {}", ctx.attribute("requestId"), e.getClass().getName());
            error(ctx, INTERNAL_ERROR);
        });
    }

    static void list(Context context, List<?> items) {
        context.json(new Items(items.size(), items));
    }

    private static void error(Context context, Problem problem) {
        if (problem == UNAUTHENTICATED) {
            context.header("WWW-Authenticate", "TestUser realm=\"local\"");
        }
        context.attribute("problem", problem.name());
        context.status(problem.status).json(new ErrorBody(problem.name(), problem.message));
    }

    private record ErrorBody(String code, String message) {
    }

    private record Items(int total, List<?> items) {
    }
}
