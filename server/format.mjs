// AI가 답을 쓰는 모양. 사용자가 고치면 보드 옆의 글 파일에 남는다.
import fs from 'node:fs';

const MAX = 4000; // 실행 명령에 실려 가서 윈도우의 길이 한도(약 3만 자)에 걸린다

export const DEFAULT_FORMAT = `- 짧고 쉬운 해요체로, 옆에서 말하듯 쓴다.
- 카드를 만들었으면 무엇을 했는지만 두세 문장으로 쓴다. 카드에 적은 내용을 되풀이하지 않는다.
- 꼭 봐야 할 말만 **굵게** 쓴다.
- 여러 가지를 말할 때만 "- " 목록으로 한 줄에 하나씩 쓴다. 아주 길 때만 "## 제목"으로 나눈다.
- 확인 못 한 것이나 정할 것은 끝에 짧게 쓴다.`;

export function openFormat(file) {
  return {
    read: () => (fs.existsSync(file) && fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim()) || DEFAULT_FORMAT,
    /** 너무 길면 이유를 돌려준다. */
    check: (text) => (text.length > MAX ? `답변 형식이 너무 길어요 (${MAX}자까지)` : undefined),
    /** 비우면 처음 형식으로 돌아간다. */
    write: (text) => (text.trim() ? fs.writeFileSync(file, `${text.trim()}\n`) : fs.rmSync(file, { force: true })),
  };
}
