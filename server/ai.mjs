// 이 컴퓨터에 깔린 Claude Code를 한 번 불러 답을 받는다.
// AI는 작업 폴더(dir)와 인터넷을 읽기만 하고, 카드 변경은 ops로 돌려준다. 파일은 서버가 쓴다.
import { spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';
import { SCHEMA, guideFor, promptFor } from './guide.mjs';

/** 쓰고 있는 도구를 쉬운 말로 */
function describe({ name, input }) {
  if (name === 'StructuredOutput') return '답과 카드를 정리하고 있어요';
  if (name === 'WebSearch') return `인터넷에서 찾고 있어요 (${input?.query ?? ''})`;
  if (name === 'WebFetch') return `웹 페이지를 읽고 있어요 (${URL.parse(input?.url)?.hostname ?? ''})`;
  if (name !== 'Read') return '파일을 찾고 있어요';
  const file = String(input?.file_path ?? '');
  return /\.(png|jpe?g|gif|webp)$/i.test(file) ? '그림을 보고 있어요' : `파일을 읽고 있어요 (${path.basename(file)})`;
}

/** claude가 알려 준 사용량을 { weekly, fiveHour }로. 모르는 칸은 null. */
export function usageFrom(info) {
  const pick = (limit) =>
    Number.isFinite(limit?.utilization) && Number.isFinite(limit.resetsAt)
      ? { used: Math.min(100, Math.round(limit.utilization * 100)), resetsAt: limit.resetsAt * 1000 }
      : null;
  return { weekly: pick(info?.unifiedWindows?.seven_day), fiveHour: pick(info?.unifiedWindows?.five_hour) };
}

/**
 * { reply, choices, ops }를 돌려준다. signal로 멈출 수 있다.
 * dir은 AI가 읽는 폴더, assets는 거기서 본 assets 폴더의 길이다.
 * 하는 일이 바뀌면 onProgress(글), 사용량을 알게 되면 onUsage(usage)를 부른다.
 */
export function askClaude({ dir, assets, format, signal, model, onProgress, onUsage, ...context }) {
  const args = [
    '--print',
    '--restricted', // 명령 실행을 빼고, 파일은 이 폴더 안만 본다
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
    '--tools', 'Read,Glob,Grep,WebSearch,WebFetch',
    '--allowedTools', 'WebSearch,WebFetch', // 물어볼 사람이 없어서 미리 허락한다
    '--output-format', 'stream-json',
    '--verbose', // stream-json에 필요하다
    '--json-schema', JSON.stringify(SCHEMA),
    '--append-system-prompt', guideFor(assets, format),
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
      if (event.type === 'rate_limit_event') {
        const usage = usageFrom(event.rate_limit_info);
        if (usage.weekly || usage.fiveHour) onUsage(usage); // 빈 소식으로 아는 값을 지우지 않는다
      }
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
