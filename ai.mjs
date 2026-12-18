// 이 컴퓨터에 깔린 Claude Code를 한 번 불러 답을 받는다.
// AI는 보드 폴더를 읽기만 하고, 카드 변경은 ops로 돌려준다. 파일은 서버가 쓴다.
import { spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { SIZES } from './public/model.mjs';

const HISTORY = 30; // 같이 보내는 최근 대화 수

const SCHEMA = {
  type: 'object',
  required: ['reply', 'ops'],
  properties: {
    reply: { type: 'string', description: '대화창에 보일 답' },
    choices: {
      type: 'array',
      items: { type: 'string' },
      description: '사용자에게 고르라고 물을 때만: 버튼으로 보일 짧은 선택지 2~4개',
    },
    ops: {
      type: 'array',
      description: '보드에 할 변경. 없으면 빈 배열',
      items: {
        type: 'object',
        required: ['id', 'set'],
        properties: {
          id: { type: 'string' },
          set: {
            type: ['object', 'null'],
            properties: {
              type: { type: 'string', enum: Object.keys(SIZES) },
              x: { type: 'number' },
              y: { type: 'number' },
              w: { type: 'number' },
              h: { type: 'number' },
              text: { type: 'string' },
              src: { type: 'string', description: 'image 카드의 그림 파일. 예: assets/a.png' },
            },
          },
        },
      },
    },
  },
};

const GUIDE = `너는 사용자와 같은 보드(피그마 같은 무한 캔버스)를 보며 같이 기획하는 동료다. 사용자는 보드 옆 대화창에서 말한다.

답(reply)
- 짧고 쉬운 한국어 해요체로 쓴다. 마크다운 없이 글만 쓴다. 카드는 id 말고 카드의 글이나 위치로 부른다.
- 사용자가 골라야 이야기가 풀릴 때는 reply에 질문을 쓰고 choices에 선택지를 넣는다. 사용자는 버튼을 누르거나 직접 쓴다.
- 보드에 남길 만한 내용은 카드로 만들고, 답에는 무엇을 했는지만 짧게 쓴다. 질문이나 잡담이면 카드 없이 답만 한다.

보드 변경(ops)
- { id, set }: set에는 바꿀 값만 적는다. set이 null이면 그 카드를 지운다.
- 새 카드는 안 쓰인 id와 type, x, y, text를 적는다. 기본 크기[w, h]: ${JSON.stringify(SIZES)}
- type: note(메모), rect(네모), ellipse(원), text(큰 제목 글), image(그림, text는 그림 아래 설명). 메모와 글은 늘 도형 위에 보인다.
- image 카드는 이미 있는 assets/ 그림으로만 만든다. 그림을 새로 그릴 수는 없다.
- x, y는 카드의 왼쪽 위다. 오른쪽과 아래로 갈수록 커진다. 다른 카드와 겹치지 않게 20 이상 띄운다.
- 메모 한 줄에 한글 약 12자, 기본 크기에 6줄쯤 들어간다. 글이 길면 h를 키운다.
- by가 "me"인 카드는 사용자가 쓴 것이다. 부탁받았을 때만 고치거나 지운다. 의견은 옆에 새 메모로 단다.
- 사용자가 붙인 그림이나 고른 그림 카드는 추측하지 말고 Read로 그 파일을 열어 본 뒤 답한다.
- 파일은 읽을 수만 있다. 카드는 ops로만 바꾼다.`;

function line({ by, text, selected, images, choices }) {
  if (by !== 'me') return `AI: ${text}${choices?.length ? ` [선택지: ${choices.join(' / ')}]` : ''}`;
  const card = selected ? ` [고른 카드: ${selected}]` : '';
  const picture = images?.length ? ` [붙인 그림: ${images.join(', ')}]` : '';
  return `사용자${card}${picture}: ${text}`;
}

function promptFor({ cards, messages }) {
  return [
    `지금 보드의 카드:\n${JSON.stringify(cards)}`,
    `대화 (마지막 AI 답 뒤에 온 사용자 말에 모두 답한다):\n${messages.slice(-HISTORY).map(line).join('\n')}`,
  ].join('\n\n');
}

/** 쓰고 있는 도구를 쉬운 말로 */
function describe({ name, input }) {
  if (name === 'StructuredOutput') return '답과 카드를 정리하고 있어요';
  if (name !== 'Read') return '파일을 찾고 있어요';
  const file = String(input?.file_path ?? '');
  return /\.(png|jpe?g|gif|webp)$/i.test(file) ? '그림을 보고 있어요' : `파일을 읽고 있어요 (${path.basename(file)})`;
}

/** { reply, choices, ops }를 돌려준다. signal로 멈출 수 있고, 하는 일이 바뀌면 onProgress(글)를 부른다. */
export function askClaude({ dir, signal, model, onProgress, ...context }) {
  const args = [
    '--print',
    '--restricted', // 명령 실행을 빼고, 파일은 이 폴더 안만 본다
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
    '--tools', 'Read,Glob,Grep',
    '--output-format', 'stream-json',
    '--verbose', // stream-json에 필요하다
    '--json-schema', JSON.stringify(SCHEMA),
    '--append-system-prompt', GUIDE,
    ...(model ? ['--model', model] : []),
  ];
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd: dir, signal, windowsHide: true });
    let result;
    let stderr = '';
    child.stderr.setEncoding('utf8').on('data', (text) => (stderr += text));
    readline.createInterface({ input: child.stdout }).on('line', (text) => {
      let event;
      try {
        event = JSON.parse(text);
      } catch {
        return; // 진행 상황이 아닌 줄
      }
      if (event.type === 'result') result = event;
      if (event.type !== 'assistant') return;
      const tool = event.message.content.findLast((block) => block.type === 'tool_use');
      onProgress(tool ? describe(tool) : '생각하고 있어요');
    });
    child.on('error', (err) =>
      reject(err.code === 'ENOENT' ? new Error('Claude Code가 안 깔려 있어요 (claude 명령을 못 찾음)') : err),
    );
    child.on('close', (code) => {
      if (result?.structured_output) resolve(result.structured_output);
      else reject(new Error(result?.result || stderr.trim() || `claude가 답 없이 끝났어요 (${code})`));
    });
    child.stdin.on('error', () => {}); // 실행에 실패하면 위에서 이유를 알려 준다
    child.stdin.end(promptFor(context));
  });
}
