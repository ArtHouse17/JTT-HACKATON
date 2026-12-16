param(
    [string]$BaseUrl = 'http://127.0.0.1:8080/api/v1',
    [switch]$AfterRestart
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$report = [System.Collections.Generic.List[string]]::new()

function Add-KrugSection([string]$Title) {
    $report.Add("## $Title")
    $report.Add('')
}

function Assert-Krug([bool]$Condition, [string]$Message) {
    if (!$Condition) {
        throw $Message
    }
}

function Invoke-KrugApi([string]$Method, [string]$Route, [int]$User = 0, [string]$Json = '', [int]$Expected = 200) {
    $parameters = @{
        Method = $Method
        Uri = $BaseUrl + $Route
        SkipHttpErrorCheck = $true
        TimeoutSec = 15
    }
    $command = "curl -i -X $Method"
    if ($User) {
        $parameters.Headers = @{'X-User-Id' = [string]$User}
        $command += " -H 'X-User-Id: $User'"
    }
    if ($Json) {
        $parameters.Body = $Json
        $parameters.ContentType = 'application/json'
        $command += " -H 'Content-Type: application/json' -d '$Json'"
    }
    $response = Invoke-WebRequest @parameters
    $status = [int]$response.StatusCode
    Assert-Krug ($status -eq $Expected) "$Method $Route вернул $status, ожидался $Expected. $($response.Content)"
    $report.Add('```sh')
    $report.Add($command + ' "$api' + $Route + '"')
    $report.Add('```')
    $report.Add('')
    $report.Add('```http')
    $report.Add("HTTP $status")
    $data = $null
    if ($status -eq 204) {
        Assert-Krug ($response.RawContentLength -eq 0) 'В ответе 204 обнаружено тело.'
    } else {
        $report.Add([string]$response.Content)
        $data = $response.Content | ConvertFrom-Json
        if ($null -ne $data.total) {
            Assert-Krug ($data.total -eq $data.items.Count) 'Количество элементов не совпало с total.'
        }
    }
    $report.Add('```')
    $report.Add('')
    return $data
}

if (!$AfterRestart) {
    $report.Add('# Проверка API на демонстрационных данных')
    $report.Add('')
    $report.Add('Для повторения нужны новая база с `DEMO_SEED=true` и Bash. Выполняйте команды по порядку. В первом запросе сервер вернёт `401`, потому что в нём нет `X-User-Id`. Два следующих запроса показывают, что код у `user1` остаётся прежним. Под каждой командой указаны HTTP-статус и тело ответа без заголовков. Коды новых пользователей и номера записей у вас могут отличаться.')
    $report.Add('')
    $report.Add('```sh')
    $report.Add('api=http://127.0.0.1:8080/api/v1')
    $report.Add('```')
    $report.Add('')
    Add-KrugSection 'Как получить свой код'
    $null = Invoke-KrugApi GET /me -Expected 401
    $profile = Invoke-KrugApi GET /me 1
    $repeat = Invoke-KrugApi GET /me 1
    Assert-Krug ($profile.referralCode -eq 'DEMO0001' -and $repeat.referralCode -eq $profile.referralCode) 'Нужны демонстрационные профили U1–U5.'
    Add-KrugSection 'После ошибки в коде логин остаётся свободным'
    $null = Invoke-KrugApi POST /users -Json '{"login":"user6","referralCode":"ZZZZ9999"}' -Expected 400
    $empty = Invoke-KrugApi GET /me/referrals 1
    Assert-Krug ($empty.total -eq 0) 'Используйте отдельный чистый стенд.'
    $invited = Invoke-KrugApi POST /users -Json '{"login":"user6","referralCode":"DEMO0001"}'
    Assert-Krug ($invited.id -eq 6 -and $invited.invitedById -eq 1) 'Проверьте начальные данные.'
    $null = Invoke-KrugApi GET /me/referrals 1
    $null = Invoke-KrugApi GET /me/referrals 2
    foreach ($user in 1, 6) {
        $friends = Invoke-KrugApi GET /me/friends $user
        Assert-Krug ($friends.total -eq 0) 'Приглашение не должно создавать дружбу.'
    }
    Add-KrugSection 'Регистрация без приглашения и повтор с тем же логином'
    $independent = Invoke-KrugApi POST /users -Json '{"login":"user7"}'
    Assert-Krug ($null -eq $independent.invitedById) 'У пользователя не должно быть пригласившего.'
    $null = Invoke-KrugApi POST /users -Json '{"login":"user7"}' -Expected 409

    Add-KrugSection 'Кто видит заявку и кто может её принять'
    $request = Invoke-KrugApi POST /friend-requests 2 '{"recipientId":3}'
    $repeat = Invoke-KrugApi POST /friend-requests 2 '{"recipientId":3}'
    Assert-Krug ($request.id -eq $repeat.id) 'Появилась вторая открытая заявка.'
    $null = Invoke-KrugApi GET /me/friend-requests/incoming 3
    $null = Invoke-KrugApi GET /me/friend-requests/incoming 2
    $accept = "/friend-requests/$($request.id)/accept"
    $null = Invoke-KrugApi POST $accept 4 -Expected 403
    $null = Invoke-KrugApi POST /friend-requests 3 '{"recipientId":2}' 409
    Add-KrugSection 'После принятия оба пользователя видят друг друга в друзьях'
    $null = Invoke-KrugApi POST $accept 3
    $again = Invoke-KrugApi POST $accept 3
    Assert-Krug ($again.friendshipActive -eq $true) 'Дружба не появилась.'
    $null = Invoke-KrugApi GET /me/friends 2
    $null = Invoke-KrugApi GET /me/friends 3

    Add-KrugSection 'Три заявки от user4 к user5'
    $request = Invoke-KrugApi POST /friend-requests 4 '{"recipientId":5}'
    $null = Invoke-KrugApi POST "/friend-requests/$($request.id)/reject" 5
    $request = Invoke-KrugApi POST /friend-requests 4 '{"recipientId":5}'
    $null = Invoke-KrugApi POST "/friend-requests/$($request.id)/cancel" 4
    $null = Invoke-KrugApi POST /friend-requests 4 '{"recipientId":5}'
    $outgoing = Invoke-KrugApi GET /me/friend-requests/outgoing 4
    Assert-Krug (($outgoing.items.status -join ',') -eq 'pending,cancelled,rejected') 'Неверная история заявок.'

    Add-KrugSection 'Повторное принятие старой заявки не восстанавливает дружбу'
    $request = Invoke-KrugApi POST /friend-requests 1 '{"recipientId":6}'
    $accept = "/friend-requests/$($request.id)/accept"
    $null = Invoke-KrugApi POST $accept 6
    $null = Invoke-KrugApi DELETE /me/friends/1 6 -Expected 204
    $null = Invoke-KrugApi DELETE /me/friends/1 6 -Expected 204
    $old = Invoke-KrugApi POST $accept 6
    Assert-Krug ($old.status -eq 'accepted' -and !$old.friendshipActive) 'Старое принятие вернуло дружбу.'
    $null = Invoke-KrugApi GET /me/friends 1
    $null = Invoke-KrugApi GET /me/friends 6
    $null = Invoke-KrugApi GET /me/referrals 1
} else {
    Add-KrugSection 'Проверка после перезапуска'
    $report.Add('В корне проекта выполните `docker compose restart app`. Когда сервис запустится, повторите восемь запросов ниже. Чтобы перезапустить ещё и PostgreSQL, выполните `docker compose down`, затем `docker compose up -d`. Сохраните том `pgdata` и сравните ответы с первым прогоном.')
    $report.Add('')
    $profile = Invoke-KrugApi GET /me 1
    $invited = Invoke-KrugApi GET /me 6
    $referrals = Invoke-KrugApi GET /me/referrals 1
    $left = Invoke-KrugApi GET /me/friends 2
    $right = Invoke-KrugApi GET /me/friends 3
    $incoming = Invoke-KrugApi GET /me/friend-requests/incoming 5
    $history = Invoke-KrugApi GET /me/friend-requests/outgoing 4
    $removed = Invoke-KrugApi GET /me/friend-requests/outgoing 1
    Assert-Krug ($profile.referralCode -eq 'DEMO0001' -and $invited.invitedById -eq 1) 'Не сохранилась регистрация.'
    Assert-Krug ($referrals.total -eq 1 -and $referrals.items[0].id -eq 6) 'Не сохранилось приглашение.'
    Assert-Krug ($left.items[0].id -eq 3 -and $right.items[0].id -eq 2) 'Не сохранилась дружба.'
    Assert-Krug ($incoming.total -eq 1 -and $history.total -eq 3) 'Не сохранились заявки.'
    Assert-Krug ($removed.items[0].status -eq 'accepted' -and !$removed.items[0].friendshipActive) 'Потеряно старое решение.'
}

$report
