# 보드

사용자와 AI가 같이 쓰는 피그마 같은 보드. 프로젝트를 가리지 않는 범용 도구다.
작게 만들고 기능을 하나씩 더한다. 화면 글씨는 짧고 쉬운 한국어로 쓴다.

## 켜기

- 처음 한 번: `npm install`
- `npm start` → 화면을 묶고(`dist/`) http://127.0.0.1:4747 을 연다 (보드 파일은 `board.json`)
- 프로젝트에서 쓰기: `npm start -- <프로젝트 폴더>` → 보드는 `<폴더>/board/board.json`, 보드 AI는 프로젝트 폴더 전체(AGENTS.md 등)를 읽는다.
- 보드 파일만 따로: `npm start -- <경로/board.json>`. 동시에 둘을 켜려면 `PORT`를 바꾼다.
- 화면(`ui/`)을 고쳤으면 `npm run build` 뒤 새로고침, 서버를 고쳤으면 다시 켠다.
- 시험: `npm test`, 타입 검사: `npx tsc`

## AI가 보드를 읽고 고치는 법

보드 파일을 직접 읽고 고친다. 저장하면 열려 있는 화면에 바로 나온다.

```json
{ "cards": { "idea-1": { "type": "note", "by": "ai", "x": 0, "y": 0, "w": 200, "h": 160, "text": "글" } } }
```

- `type`: `note`(메모) · `rect`(네모) · `ellipse`(원) · `text`(큰 글) · `image`(그림, `src`는 `assets/파일이름`, `text`는 설명) · `table`(표, `rows`는 줄마다 칸 글의 배열이고 첫 줄이 제목 줄, `text`는 표 이름)
- 자리와 크기 없이 붙는 것: `line`(화살표, `from`과 `to`에 카드 id) · `comment`(카드 댓글, `on`에 카드 id). 카드를 지우면 같이 지운다.
- `color`: `yellow` `blue` `green` `pink` `purple` `gray`. 없으면 `by`로 정한다.
- `by`: `ai`(파랑) · `me`(사용자, 노랑). AI가 만든 카드는 꼭 `ai`로 쓴다.
- `x`, `y`는 왼쪽 위. 오른쪽과 아래로 갈수록 커진다. 글이 길면 카드가 아래로 늘어난다. 메모의 첫 줄은 굵은 제목으로 보인다.
- 사용자가 동시에 고칠 수 있다. 고치기 직전에 다시 읽고, **필요한 카드만** 고친다. 파일을 통째로 새로 쓰지 않는다.
- 사용자 카드(`me`)는 부탁받았을 때만 고치거나 지운다. 의견은 `comment`로 단다.

그림과 대화에 붙인 문서(.md, .txt)는 보드 파일 옆 `assets/`에 저장된다.

## 보드 안의 AI 대화

- 화면 오른쪽 대화창에서 말하면 서버가 이 컴퓨터의 `claude`를 부른다(`server/ai.mjs`). 터미널에서 하는 대화와는 다른 AI라 서로의 대화는 모른다.
- 보드 AI는 프로젝트 폴더(보드 파일만 따로 열었으면 그 파일이 있는 폴더)를 읽기만 한다. 카드 변경은 op로 돌려주고 서버가 넣는다.
- 보드 AI는 인터넷을 찾아볼 수 있다. 그림은 AI가 주소만 주고 서버가 받아 `assets/`에 넣는다(`server/web.mjs`, 10MB까지, 영상은 안 됨).
- 말할 때마다 새로 부른다. 보드 전체와 지금 대화의 최근 30개를 같이 보낸다.
- 보낸 말을 고치거나 Ctrl+Enter로 끼어들면 지금 답을 버리고 다시 부른다. 고쳐도 앞 답이 바꾼 카드는 저절로 되돌리지 않고, AI에게 어떤 카드인지 알려 준다(`revised`).
- 대화는 보드 옆 `board.chat.json`에 남는다(`chats`가 대화들, `current`가 지금 대화). 터미널의 AI가 앞 얘기를 알고 싶으면 이 파일을 읽는다.

## 파일

파일 하나에 기능 하나. 새 기능은 새 파일에 만들고, 부탁받은 것만 가장 작게 만든다.

- `model.mjs`: 카드 규칙(서버와 화면이 같이 씀)
- `server.mjs`: 켜기와 주소 나누기
- `server/`: `board`(카드 파일) · `chat`(대화) · `assets`(그림과 문서) · `web`(인터넷 그림) · `ai`(Claude 부르기) · `guide`(AI에게 주는 안내)
- `ui/src/board/`: 보드 화면(카드, 표, 댓글, 선, 도구 막대, 자판)
- `ui/src/chat/`: 오른쪽 AI 대화창
- `ui/src/lib/`: 화면의 상태(`board` 카드, `save` 저장, `history` 되돌리기, `talk`·`draft` 대화)
- `ui/src/components/ui/`: shadcn/ui 부품
- 화면은 React, TypeScript, Vite, Tailwind CSS, React Flow, Motion으로 만들었다.
