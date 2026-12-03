# API

저는 장부 항목의 추가, 조회, 수정, 삭제를 `/api/entries`에 두었습니다. 기본 주소는 `http://localhost:3000` 입니다. `localhost`와 `127.0.0.1`은 로그인하지 않습니다. ngrok 공개 주소로 들어올 때만 `.env`의 아이디와 비밀번호를 확인합니다. 그 값은 저장소에 넣지 않고 `.env`에만 둡니다.

화면에서 쓰는 추가·수정·삭제는 같은 주소의 `/api`로 갑니다. 로컬에서는 브라우저가 로그인 없이 이 경로를 호출합니다.

응답의 `amount`는 사람이 읽는 금액입니다. 원은 원 단위, 달러는 달러 단위입니다. 데이터베이스 안의 `amount_minor`는 원 또는 센트이고, API 응답에는 나오지 않습니다.

## 한눈에 보기

| 하는 일        | 메서드 | 경로                         | SQL                                                                                 | 성공 | 자주 나는 오류 |
| -------------- | ------ | ---------------------------- | ----------------------------------------------------------------------------------- | ---- | -------------- |
| 분류 목록      | GET    | `/api/categories`            | `SELECT id, name, kind, description FROM categories ORDER BY id`                    | 200  | 401            |
| 분류 하나      | GET    | `/api/categories/:id`        | `SELECT ... FROM categories WHERE id = ?`                                           | 200  | 400, 404       |
| 장부 목록      | GET    | `/api/entries`               | `SELECT ... FROM entries JOIN categories`                                           | 200  | 400            |
| 장부 하나      | GET    | `/api/entries/:id`           | 같은 SELECT에 `WHERE entries.id = ?`                                                | 200  | 400, 404       |
| 장부 추가      | POST   | `/api/entries`               | `INSERT INTO entries (...) VALUES (?, ?, ?, ?, ?, 0, ?, ?)`                         | 201  | 400            |
| 장부 전체 수정 | PUT    | `/api/entries/:id`           | `UPDATE entries SET category_id = ?, ... WHERE id = ?`                              | 200  | 400, 404       |
| 장부 일부 수정 | PATCH  | `/api/entries/:id`           | 같은 UPDATE. 보낸 칸만 바꾸고 나머지는 유지                                         | 200  | 400, 404       |
| 장부 삭제      | DELETE | `/api/entries/:id`           | `DELETE FROM entries WHERE id = ?`                                                  | 200  | 400, 404       |
| 월별 합계      | GET    | `/api/summary?month=YYYY-MM` | `SELECT ... SUM(entries.amount_minor) ... GROUP BY categories.id, entries.currency` | 200  | 400            |

목록 SELECT에는 조건이 있을 수 있습니다.

- `month=2026-12` 이면 `entries.occurred_on >= ? AND entries.occurred_on < ?`
- `categoryId=1` 이면 `entries.category_id = ?`

정렬은 `entries.occurred_on DESC, entries.id DESC` 입니다.

`?` 자리는 값을 붙입니다. 메모에 SQL을 적어도 글자로 저장되고, 표가 지워지지 않습니다.

## 분류

`kind`는 `income`(수입) 또는 `expense`(지출)입니다. 분류는 서버가 처음 넣을 때 만듭니다. 추가·수정·삭제 API는 없습니다.

```http
GET /api/categories
GET /api/categories/1
```

하나 조회의 없는 번호는 404, `abc`처럼 정수가 아니면 400입니다.

```json
{ "error": { "message": "해당 번호의 분류가 없습니다." } }
```

## 장부 한 줄의 모양

```json
{
  "id": 1,
  "categoryId": 1,
  "categoryName": "상가 월세",
  "kind": "income",
  "occurredOn": "2026-12-05",
  "amount": 850000,
  "currency": "KRW",
  "memo": "[예시] 12월 상가 월세",
  "example": true,
  "createdAt": "2026-12-03T05:05:57.329Z",
  "updatedAt": "2026-12-03T05:05:57.329Z"
}
```

목록은 `{ "entries": [ ... ] }`, 한 줄은 `{ "entry": { ... } }` 입니다. `example: true` 는 샘플입니다.

## 추가

`POST /api/entries`

필수: `categoryId`(숫자), `occurredOn`(`YYYY-MM-DD`), `amount`(숫자), `currency`(`KRW` 또는 `USD`). `memo`는 없어도 됩니다. 200자 이하입니다.

```json
{
  "categoryId": 2,
  "occurredOn": "2026-04-03",
  "amount": 470000,
  "currency": "KRW",
  "memo": "시연용 원룸"
}
```

성공하면 201과 `{ "entry": { ... } }` 입니다. 이렇게 넣은 줄은 `example: false` 입니다.

달러 예: `"amount": 12.34, "currency": "USD"`.

## 수정

PUT은 추가와 같은 칸을 모두 보냅니다. 빠지면 400입니다.

PATCH는 고칠 칸만 보냅니다. 본문이 `{}` 이면 400입니다. 금액만 보내면 기존 통화 기준으로 다시 검사합니다. 예를 들어 12.34달러를 원화로만 바꾸면, 원화는 정수여야 해서 400입니다.

```json
{ "memo": "메모만 고침" }
```

없는 번호는 404입니다.

```json
{ "error": { "message": "해당 번호의 장부 항목이 없습니다." } }
```

## 삭제

`DELETE /api/entries/9`

```json
{ "ok": true, "id": 9 }
```

## 월별 합계

`GET /api/summary?month=2026-12`

`month`가 없으면 400입니다. 원과 달러를 환율로 섞지 않습니다. 기록이 없어도 두 통화 모두 0으로 나옵니다.

```json
{
  "summary": {
    "month": "2026-12",
    "currencies": [
      { "currency": "KRW", "income": 1300000, "expense": 210000, "net": 1090000 },
      { "currency": "USD", "income": 32.4, "expense": 0, "net": 32.4 }
    ],
    "byCategory": []
  }
}
```

위 숫자는 샘플만 있을 때의 2026년 12월입니다. `byCategory`에는 분류마다 합계와 건수가 들어갑니다.

## 거절하는 입력

상태 코드와 문장은 JSON입니다. 칸을 집어낼 수 있으면 `field`도 있습니다.

| 상황                            | 코드 | 안내                                                             |
| ------------------------------- | ---- | ---------------------------------------------------------------- |
| 날짜, 분류, 금액, 통화가 빠짐   | 400  | 다음 항목을 입력해 주세요: …                                     |
| 금액이 0 또는 음수              | 400  | 금액은 0보다 커야 합니다. …                                      |
| 금액이 글자이거나 따옴표로 감쌈 | 400  | 금액은 숫자여야 합니다. …                                        |
| 원인데 소수                     | 400  | 원화는 원 단위 정수로 입력해 주세요.                             |
| 달러가 소수점 셋째 자리         | 400  | 달러는 소수점 둘째 자리까지만 입력해 주세요.                     |
| `2026-02-31`처럼 없는 날        | 400  | 없는 날짜입니다: …                                               |
| `2026/03/05`처럼 형식이 다름    | 400  | 날짜는 YYYY-MM-DD 형식이어야 합니다.                             |
| 통화가 KRW, USD가 아님          | 400  | 통화는 KRW(원) 또는 USD(달러)만 사용할 수 있습니다.              |
| 분류 번호가 없거나 문자         | 400  | 선택한 분류가 없습니다 / 분류 번호는 1 이상의 정수여야 합니다.   |
| `{` 처럼 JSON이 깨짐            | 400  | 요청 본문이 올바른 JSON이 아닙니다.                              |
| Content-Type 없이 POST          | 400  | 요청 본문이 없습니다. Content-Type을 application/json으로 …      |
| 주소의 id가 `abc`               | 400  | 번호는 1 이상의 정수여야 합니다.                                 |
| `month=2026-13`                 | 400  | 월은 01부터 12까지입니다.                                        |
| 없는 장부 번호                  | 404  | 해당 번호의 장부 항목이 없습니다.                                |
| `/api/없는주소`                 | 404  | 요청한 API 주소가 없습니다.                                      |
| ngrok 공개 주소에서 인증 없음   | 401  | 인증이 필요합니다. 로컬 주소는 해당 없습니다.                    |
| 페이지 주소에 POST              | 405  | 이 주소는 페이지 조회만 받습니다.                                |
| 데이터베이스 오류 등            | 500  | 서버에서 요청을 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요. |

500 응답에는 내부 오류 문장이나 스택을 넣지 않습니다. 서버 로그에만 남습니다. 처리하지 못한 요청이 있어도 프로세스는 종료되지 않습니다.

쿼리의 `categoryId`는 주소에 들어가므로 글자 `"1"`이 정상입니다. JSON 본문의 `categoryId`는 숫자여야 합니다. `"categoryId": "1"` 은 400입니다.
