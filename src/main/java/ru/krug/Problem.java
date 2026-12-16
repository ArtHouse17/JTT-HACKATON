package ru.krug;

public enum Problem {
    INVALID_BODY(400, "Проверьте структуру JSON и набор полей."),
    INVALID_LOGIN(400, "Логин должен содержать от 1 до 32 латинских букв, цифр или знаков подчёркивания."),
    INVALID_REFERRAL_CODE(400, "Введите восемь заглавных латинских букв или цифр."),
    UNKNOWN_REFERRAL_CODE(400, "Такого кода приглашения нет."),
    INVALID_ID(400, "Укажите целочисленный ID от 1 до 2147483647."),
    SELF_REQUEST(400, "Заявку нельзя отправить себе."),
    SELF_FRIEND(400, "Собственный ID нельзя указывать при удалении друга."),
    UNAUTHENTICATED(401, "Укажите действительный X-User-Id."),
    FORBIDDEN(403, "У вас нет права на это действие с заявкой."),
    USER_NOT_FOUND(404, "Пользователь не найден."),
    REQUEST_NOT_FOUND(404, "Заявка не найдена."),
    ROUTE_NOT_FOUND(404, "Маршрут не найден."),
    LOGIN_TAKEN(409, "Этот логин уже занят."),
    ALREADY_FRIENDS(409, "Вы уже друзья."),
    INCOMING_PENDING(409, "У вас есть встречная заявка. Откройте входящие."),
    REQUEST_CLOSED(409, "Заявка уже закрыта с другим решением."),
    INTERNAL_ERROR(500, "Не удалось выполнить запрос."),
    SERVICE_UNAVAILABLE(503, "Сервис временно недоступен. Повторите позже.");

    public final int status;
    public final String message;

    Problem(int status, String message) {
        this.status = status;
        this.message = message;
    }

    public Failure error() {
        return new Failure(this);
    }

    public static final class Failure extends RuntimeException {
        public final Problem problem;

        private Failure(Problem problem) {
            super(problem.message);
            this.problem = problem;
        }
    }
}
