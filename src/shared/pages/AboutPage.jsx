export function AboutPage({ data }) {
  return (
    <>
      <header className="intro">
        <p className="eyebrow">한밭대학교 · HBNU</p>
        <h1>이 장부가 하는 일</h1>
        <p className="lede">
          월세와 미국 주식 배당, 대출 이자처럼 들쑥날쑥한 돈을 한 달 단위로 적는 장부입니다. 화면은
          서버와 브라우저가 <code>src/shared</code>의 같은 컴포넌트로 그립니다.
        </p>
      </header>
      <section className="panel" aria-labelledby="flow-title">
        <h2 id="flow-title">요청이 지나가는 길</h2>
        <ol className="steps">
          <li>브라우저가 페이지를 열면 Express가 SQLite에서 그 달의 장부를 읽습니다.</li>
          <li>React가 그 데이터로 HTML을 만들고, 브라우저가 먼저 그 HTML을 보여 줍니다.</li>
          <li>
            줄을 추가하면 <code>POST /api/entries</code> 가 <code>INSERT</code> 합니다.
          </li>
          <li>
            목록과 한 줄 조회는 <code>GET</code> 이고 SQL은 <code>SELECT</code> 입니다.
          </li>
          <li>
            화면의 저장은 <code>PUT</code>, 일부만 고치는 요청은 <code>PATCH</code> 이며 둘 다{' '}
            <code>UPDATE</code> 입니다.
          </li>
          <li>
            삭제는 <code>DELETE /api/entries/번호</code> 이고 SQL도 <code>DELETE</code> 입니다.
          </li>
        </ol>
        <p>
          입력값이 빠지거나 금액이 0 이하이거나 날짜가 잘못되면 서버가 400과 함께 한국어 안내를
          보냅니다. 없는 번호는 404입니다. 그 문장은 화면의 오류 칸에 그대로 나옵니다.
        </p>
      </section>
      <section className="panel" aria-labelledby="sample-title">
        <h2 id="sample-title">예시 데이터</h2>
        <p>
          데이터베이스가 비어 있으면 서버가 상가 월세, 원룸 월세, 미국 주식 배당, 대출 이자, 관리비
          샘플을 넣습니다. 메모 앞에 <code>[예시]</code>가 붙고 화면에는 예시 배지가 보입니다. 직접
          추가한 항목에는 붙지 않습니다.
        </p>
        <dl className="facts">
          <div>
            <dt>과목</dt>
            <dd>{data.course}</dd>
          </div>
          <div>
            <dt>서버 시각</dt>
            <dd>
              <time dateTime={data.fetchedAt}>{data.fetchedAtLabel}</time>
            </dd>
          </div>
          <div>
            <dt>보고 있는 달</dt>
            <dd>
              <code>{data.month}</code>
            </dd>
          </div>
          <div>
            <dt>이 달의 기록</dt>
            <dd>{data.entries.length}건</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
