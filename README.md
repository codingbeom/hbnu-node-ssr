# 월세·배당 현금흐름 장부

한밭대학교 웹 서버 과제로 제가 만든 프로그램입니다. 상가 월세, 원룸 월세, 미국 주식 배당, 대출 이자처럼 들어온 돈과 나간 돈을 달에 모아 보려고 이 장부를 두었습니다.

Express가 SQLite를 읽어서 React 화면을 HTML로 먼저 그립니다. 줄을 추가하거나 고치거나 지울 때는 브라우저가 `/api`로 요청을 보냅니다. 초안은 AI 코딩 에이전트와 함께 만들었고, 확인한 내용은 [docs/AI활용-검증기록.md](docs/AI활용-검증기록.md)에 적었습니다.

## 실행

Node.js 20 이상이 필요합니다. `.env.example`은 비밀번호가 저장소에 남지 않도록 지웠으므로, 프로젝트 루트에 `.env`를 직접 만듭니다. 로컬만 쓸 때는 아래면 됩니다.

```text
PORT=3000
DATABASE_PATH=data/ledger.sqlite
```

```bash
npm install
npm run dev
```

서버를 켜면 터미널에 `http://localhost:포트`가 나옵니다. 기본 포트는 3000입니다. 이 주소는 로그인 없이 열립니다. `.env`의 아이디와 비밀번호는 ngrok 공개 주소로 접속할 때만 사용합니다.

## 포트 바꾸기

`.env`의 `PORT`를 고칩니다. 예를 들어 `PORT=3333`입니다. `.env`의 포트가 셸에 남아 있는 `PORT`보다 우선합니다.

`npm run dev`는 `.env`를 저장하면 서버를 다시 띄웁니다. `npm start`는 직접 끄고 다시 켜야 합니다. 터미널에 찍힌 주소로 엽니다.

로컬 주소는 포트를 바꿔도 로그인 창이 나오면 안 됩니다. `localhost`에서 401이 보이면 그 포트는 다른 프로그램입니다. Windows에서는 `netstat -ano | findstr :3333`으로 확인합니다.

처음 켜면 `data/ledger.sqlite` 파일을 만들고, 비어 있으면 예시 데이터를 넣습니다. 화면의 **예시** 배지와 메모의 `[예시]`가 그 샘플입니다. 직접 추가한 줄에는 붙지 않습니다.

예시만 다시 넣고 싶으면 서버를 끄고 `data/ledger.sqlite`를 지운 뒤 다시 `npm run dev` 합니다. 분류까지 지워진 빈 파일일 때만 샘플을 다시 넣습니다.

테스트와 빌드입니다.

```bash
npm test
npm run build
npm start
```

`npm start`는 빌드된 서버를 프로젝트 루트에서 실행합니다. 포트는 `.env`의 `PORT`입니다.

## 화면

| 주소       | 내용                                 |
| ---------- | ------------------------------------ |
| `/`        | 그 달의 장부. 목록, 추가, 수정, 삭제 |
| `/summary` | 월별 합계. 원과 달러는 따로 계산     |
| `/about`   | 요청이 지나가는 길                   |
| 그 외      | 404                                  |

자바스크립트를 꺼도 서버가 그린 표는 보입니다. 추가와 수정, 삭제는 자바스크립트가 켜져 있어야 합니다.

## API

장부 항목은 `/api/entries` 입니다.

| 동작        | 메서드 | SQL    |
| ----------- | ------ | ------ |
| 추가        | POST   | INSERT |
| 목록, 한 줄 | GET    | SELECT |
| 전체 수정   | PUT    | UPDATE |
| 일부 수정   | PATCH  | UPDATE |
| 삭제        | DELETE | DELETE |

자세한 표는 [docs/API.md](docs/API.md)에 있습니다. 표 구조는 [docs/데이터베이스.md](docs/데이터베이스.md), 그림은 [docs/구조.md](docs/구조.md)입니다. 제출용 보고서는 [docs/보고서.pdf](docs/보고서.pdf)입니다.

금액은 0보다 큰 양수만 받습니다. 지출도 마이너스로 적지 않고, 대출 이자 같은 분류로 구분합니다. 원은 정수, 달러는 소수점 둘째 자리까지입니다. 잘못된 값은 400, 없는 번호는 404이며 본문은 한국어 안내입니다.

## 데이터베이스

SQLite입니다. 패키지는 `sql.js`입니다. SQLite를 WebAssembly로 빌드해 둔 것이라 `npm install` 때 C++ 빌드 도구가 필요 없습니다. 제 PC가 Windows라서, 설치 때 컴파일이 필요 없는 쪽을 골랐습니다.

`better-sqlite3`는 설치할 때 네이티브 모듈을 컴파일합니다. Visual Studio 빌드 도구가 없으면 `npm install`이 실패할 수 있습니다. Node 22의 `node:sqlite`는 추가 설치가 없지만, 이 과제의 Node 조건은 20 이상이고 Node 20에는 그 모듈이 없습니다.

파일 위치는 `DATABASE_PATH`입니다. 기본값은 `data/ledger.sqlite`입니다.

## 폴더

```text
src/server     Express, SQLite, /api, HTML 응답
src/client     브라우저 진입점과 스타일
src/shared     서버와 브라우저가 같이 쓰는 화면
src/server/testing.js  테스트가 서버를 띄울 때 쓰는 출입구
test           node:test
docs           API, 표 구조, 시연 대본, 보고서
public         아이콘
scripts        개발 서버, 빌드, 테스트
data           실행하면 생기는 SQLite 파일. git에 넣지 않습니다.
dist           빌드 결과. git에 넣지 않습니다.
```

## 문서

- [보고서 PDF](docs/보고서.pdf)
- [API](docs/API.md)
- [데이터베이스](docs/데이터베이스.md)
- [구조](docs/구조.md)
- [시연 대본](docs/시연-대본.md)
- [문제 해결](docs/문제해결.md)
- [AI 활용 검증 기록](docs/AI활용-검증기록.md)

## ngrok

로컬 서버를 공개 주소로 열 때 ngrok을 씁니다. 숫자는 `.env`의 `PORT`와 같게 맞춥니다.

```bash
ngrok config add-authtoken <NGROK_AUTHTOKEN>
ngrok http 3000 --traffic-policy-file policy.yaml
```

고정 도메인이 있으면 `--domain`에 그 주소를 붙이고, `.env`의 `NGROK_DOMAIN`에도 적습니다. `something.ngrok-free.app`처럼 ngrok 주소는 도메인을 비워 두어도 알아봅니다. 공개 주소로 열면 `.env`의 `BASIC_AUTH_USERNAME`, `BASIC_AUTH_PASSWORD`를 묻습니다. `localhost`에서는 묻지 않습니다. 토큰과 도메인, 비밀번호는 `.env`에만 둡니다. `policy.yaml`은 프레임 삽입 방지, MIME 스니핑 방지, 권한 제한 헤더를 더합니다.

## 코드 형식

```bash
npm run format
npm run format:check
```
