# Проверка API на демонстрационных данных

Для повторения нужны новая база с `DEMO_SEED=true` и Bash. Выполняйте команды по порядку. В первом запросе сервер вернёт `401`, потому что в нём нет `X-User-Id`. Два следующих запроса показывают, что код у `user1` остаётся прежним. Под каждой командой указаны HTTP-статус и тело ответа без заголовков. Коды новых пользователей и номера записей у вас могут отличаться.

```sh
api=http://127.0.0.1:8080/api/v1
```

## Как получить свой код

```sh
curl -i -X GET "$api/me"
```

```http
HTTP 401
{"code":"UNAUTHENTICATED","message":"Укажите действительный X-User-Id."}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me"
```

```http
HTTP 200
{"id":1,"login":"user1","referralCode":"DEMO0001","invitedById":null,"invitedByLogin":null}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me"
```

```http
HTTP 200
{"id":1,"login":"user1","referralCode":"DEMO0001","invitedById":null,"invitedByLogin":null}
```

## После ошибки в коде логин остаётся свободным

```sh
curl -i -X POST -H 'Content-Type: application/json' -d '{"login":"user6","referralCode":"ZZZZ9999"}' "$api/users"
```

```http
HTTP 400
{"code":"UNKNOWN_REFERRAL_CODE","message":"Такого кода приглашения нет."}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me/referrals"
```

```http
HTTP 200
{"total":0,"items":[]}
```

```sh
curl -i -X POST -H 'Content-Type: application/json' -d '{"login":"user6","referralCode":"DEMO0001"}' "$api/users"
```

```http
HTTP 200
{"id":6,"login":"user6","referralCode":"D37348PV","invitedById":1,"invitedByLogin":"user1"}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me/referrals"
```

```http
HTTP 200
{"total":1,"items":[{"id":6,"login":"user6"}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 2' "$api/me/referrals"
```

```http
HTTP 200
{"total":0,"items":[]}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me/friends"
```

```http
HTTP 200
{"total":0,"items":[]}
```

```sh
curl -i -X GET -H 'X-User-Id: 6' "$api/me/friends"
```

```http
HTTP 200
{"total":0,"items":[]}
```

## Регистрация без приглашения и повтор с тем же логином

```sh
curl -i -X POST -H 'Content-Type: application/json' -d '{"login":"user7"}' "$api/users"
```

```http
HTTP 200
{"id":7,"login":"user7","referralCode":"1E0D3SUE","invitedById":null,"invitedByLogin":null}
```

```sh
curl -i -X POST -H 'Content-Type: application/json' -d '{"login":"user7"}' "$api/users"
```

```http
HTTP 409
{"code":"LOGIN_TAKEN","message":"Этот логин уже занят."}
```

## Кто видит заявку и кто может её принять

```sh
curl -i -X POST -H 'X-User-Id: 2' -H 'Content-Type: application/json' -d '{"recipientId":3}' "$api/friend-requests"
```

```http
HTTP 200
{"id":1,"senderId":2,"senderLogin":"user2","recipientId":3,"recipientLogin":"user3","status":"pending","friendshipActive":false}
```

```sh
curl -i -X POST -H 'X-User-Id: 2' -H 'Content-Type: application/json' -d '{"recipientId":3}' "$api/friend-requests"
```

```http
HTTP 200
{"id":1,"senderId":2,"senderLogin":"user2","recipientId":3,"recipientLogin":"user3","status":"pending","friendshipActive":false}
```

```sh
curl -i -X GET -H 'X-User-Id: 3' "$api/me/friend-requests/incoming"
```

```http
HTTP 200
{"total":1,"items":[{"id":1,"senderId":2,"senderLogin":"user2","recipientId":3,"recipientLogin":"user3","status":"pending","friendshipActive":false}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 2' "$api/me/friend-requests/incoming"
```

```http
HTTP 200
{"total":0,"items":[]}
```

```sh
curl -i -X POST -H 'X-User-Id: 4' "$api/friend-requests/1/accept"
```

```http
HTTP 403
{"code":"FORBIDDEN","message":"У вас нет права на это действие с заявкой."}
```

```sh
curl -i -X POST -H 'X-User-Id: 3' -H 'Content-Type: application/json' -d '{"recipientId":2}' "$api/friend-requests"
```

```http
HTTP 409
{"code":"INCOMING_PENDING","message":"У вас есть встречная заявка. Откройте входящие."}
```

## После принятия оба пользователя видят друг друга в друзьях

```sh
curl -i -X POST -H 'X-User-Id: 3' "$api/friend-requests/1/accept"
```

```http
HTTP 200
{"id":1,"senderId":2,"senderLogin":"user2","recipientId":3,"recipientLogin":"user3","status":"accepted","friendshipActive":true}
```

```sh
curl -i -X POST -H 'X-User-Id: 3' "$api/friend-requests/1/accept"
```

```http
HTTP 200
{"id":1,"senderId":2,"senderLogin":"user2","recipientId":3,"recipientLogin":"user3","status":"accepted","friendshipActive":true}
```

```sh
curl -i -X GET -H 'X-User-Id: 2' "$api/me/friends"
```

```http
HTTP 200
{"total":1,"items":[{"id":3,"login":"user3"}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 3' "$api/me/friends"
```

```http
HTTP 200
{"total":1,"items":[{"id":2,"login":"user2"}]}
```

## Три заявки от user4 к user5

```sh
curl -i -X POST -H 'X-User-Id: 4' -H 'Content-Type: application/json' -d '{"recipientId":5}' "$api/friend-requests"
```

```http
HTTP 200
{"id":2,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"pending","friendshipActive":false}
```

```sh
curl -i -X POST -H 'X-User-Id: 5' "$api/friend-requests/2/reject"
```

```http
HTTP 200
{"id":2,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"rejected","friendshipActive":false}
```

```sh
curl -i -X POST -H 'X-User-Id: 4' -H 'Content-Type: application/json' -d '{"recipientId":5}' "$api/friend-requests"
```

```http
HTTP 200
{"id":3,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"pending","friendshipActive":false}
```

```sh
curl -i -X POST -H 'X-User-Id: 4' "$api/friend-requests/3/cancel"
```

```http
HTTP 200
{"id":3,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"cancelled","friendshipActive":false}
```

```sh
curl -i -X POST -H 'X-User-Id: 4' -H 'Content-Type: application/json' -d '{"recipientId":5}' "$api/friend-requests"
```

```http
HTTP 200
{"id":4,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"pending","friendshipActive":false}
```

```sh
curl -i -X GET -H 'X-User-Id: 4' "$api/me/friend-requests/outgoing"
```

```http
HTTP 200
{"total":3,"items":[{"id":4,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"pending","friendshipActive":false},{"id":3,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"cancelled","friendshipActive":false},{"id":2,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"rejected","friendshipActive":false}]}
```

## Повторное принятие старой заявки не восстанавливает дружбу

```sh
curl -i -X POST -H 'X-User-Id: 1' -H 'Content-Type: application/json' -d '{"recipientId":6}' "$api/friend-requests"
```

```http
HTTP 200
{"id":5,"senderId":1,"senderLogin":"user1","recipientId":6,"recipientLogin":"user6","status":"pending","friendshipActive":false}
```

```sh
curl -i -X POST -H 'X-User-Id: 6' "$api/friend-requests/5/accept"
```

```http
HTTP 200
{"id":5,"senderId":1,"senderLogin":"user1","recipientId":6,"recipientLogin":"user6","status":"accepted","friendshipActive":true}
```

```sh
curl -i -X DELETE -H 'X-User-Id: 6' "$api/me/friends/1"
```

```http
HTTP 204
```

```sh
curl -i -X DELETE -H 'X-User-Id: 6' "$api/me/friends/1"
```

```http
HTTP 204
```

```sh
curl -i -X POST -H 'X-User-Id: 6' "$api/friend-requests/5/accept"
```

```http
HTTP 200
{"id":5,"senderId":1,"senderLogin":"user1","recipientId":6,"recipientLogin":"user6","status":"accepted","friendshipActive":false}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me/friends"
```

```http
HTTP 200
{"total":0,"items":[]}
```

```sh
curl -i -X GET -H 'X-User-Id: 6' "$api/me/friends"
```

```http
HTTP 200
{"total":0,"items":[]}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me/referrals"
```

```http
HTTP 200
{"total":1,"items":[{"id":6,"login":"user6"}]}
```

## Проверка после перезапуска

В корне проекта выполните `docker compose restart app`. Когда сервис запустится, повторите восемь запросов ниже. Чтобы перезапустить ещё и PostgreSQL, выполните `docker compose down`, затем `docker compose up -d`. Сохраните том `pgdata` и сравните ответы с первым прогоном.

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me"
```

```http
HTTP 200
{"id":1,"login":"user1","referralCode":"DEMO0001","invitedById":null,"invitedByLogin":null}
```

```sh
curl -i -X GET -H 'X-User-Id: 6' "$api/me"
```

```http
HTTP 200
{"id":6,"login":"user6","referralCode":"D37348PV","invitedById":1,"invitedByLogin":"user1"}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me/referrals"
```

```http
HTTP 200
{"total":1,"items":[{"id":6,"login":"user6"}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 2' "$api/me/friends"
```

```http
HTTP 200
{"total":1,"items":[{"id":3,"login":"user3"}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 3' "$api/me/friends"
```

```http
HTTP 200
{"total":1,"items":[{"id":2,"login":"user2"}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 5' "$api/me/friend-requests/incoming"
```

```http
HTTP 200
{"total":1,"items":[{"id":4,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"pending","friendshipActive":false}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 4' "$api/me/friend-requests/outgoing"
```

```http
HTTP 200
{"total":3,"items":[{"id":4,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"pending","friendshipActive":false},{"id":3,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"cancelled","friendshipActive":false},{"id":2,"senderId":4,"senderLogin":"user4","recipientId":5,"recipientLogin":"user5","status":"rejected","friendshipActive":false}]}
```

```sh
curl -i -X GET -H 'X-User-Id: 1' "$api/me/friend-requests/outgoing"
```

```http
HTTP 200
{"total":1,"items":[{"id":5,"senderId":1,"senderLogin":"user1","recipientId":6,"recipientLogin":"user6","status":"accepted","friendshipActive":false}]}
```
