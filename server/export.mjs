// 보드를 기획서(마크다운) 한 장으로 바꾼다.
import fs from 'node:fs';
import { boardOf, sectionOf } from '../model.mjs';

const MARK = '<!-- 보드에서 내보낸 문서 -->';

const oneLine = (text) => text.replace(/\s+/g, ' ').trim();
const cell = (text) => text.trim().replaceAll('|', '\\|').replace(/\r?\n/g, '<br>');
const heading = (level, text) => `${'#'.repeat(Math.min(level, 6))} ${text}`;
const indent = (text) => text.replace(/\n(?=.)/g, '\n  ');

function write({ type, text, src, url, rows }, level) {
  const name = oneLine(text);
  if (type === 'text') return heading(level + 1, name);
  if (type === 'image') return `![${name}](${src})`;
  if (type === 'link') return `- [${name || url}](${url})`;
  if (type === 'table') {
    const [head, ...body] = rows.map((row) => `| ${row.map(cell).join(' | ')} |`);
    return [...(name ? [`**${name}**`, ''] : []), head, `|${' --- |'.repeat(rows[0].length)}`, ...body].join('\n');
  }
  const [title, ...rest] = text.trim().split('\n');
  return rest.length ? `- **${title.trim()}**\n  ${indent(rest.join('\n').trim())}` : `- ${title}`;
}

export function toMarkdown(cards) {
  const all = Object.entries(cards);
  // 위에서 아래로, 왼쪽에서 오른쪽으로 읽는다
  const places = all.filter(([, c]) => 'x' in c).sort(([, a], [, b]) => a.y - b.y || a.x - b.x);
  const comments = (id) =>
    all.filter(([, c]) => c.type === 'comment' && c.on === id).map(([, c]) => `  > 댓글 (${c.by === 'me' ? '나' : 'AI'}): ${oneLine(c.text)}`);
  const part = (at, section, level) =>
    places
      .filter(([id, c]) => c.type !== 'section' && c.type !== 'board' && boardOf(cards, id) === at && sectionOf(cards, id) === section)
      .filter(([, c]) => c.text.trim() || c.src || c.url || c.rows)
      .map(([id, c]) => [write(c, level), ...comments(id)].join('\n\n'));
  /** 보드 하나: 구역 밖의 카드, 구역들, 안의 서브보드들 */
  const whole = (at, level) => {
    const inside = (type) => places.filter(([id, c]) => c.type === type && boardOf(cards, id) === at);
    return [
      ...part(at, null, level),
      ...inside('section').flatMap(([id, { text }]) => [heading(level, oneLine(text) || '이름 없는 구역'), ...comments(id), ...part(at, id, level)]),
      ...inside('board').flatMap(([id, { text }]) => [heading(level, oneLine(text) || '이름 없는 서브보드'), ...comments(id), ...whole(id, level + 1)]),
    ];
  };

  const out = [MARK, '# 보드 기획서', '다음에 내보내면 새로 써요. 고칠 것은 보드에서 고쳐 주세요.', ...whole(null, 2)];
  const nameOf = (id) => oneLine((cards[id].text || cards[id].url || '이름 없는 카드').trim().split('\n')[0]);
  const lines = all.filter(([, c]) => c.type === 'line' && cards[c.from] && cards[c.to]);
  if (lines.length) {
    out.push('## 이어진 것', lines.map(([, c]) => `- ${nameOf(c.from)} → ${nameOf(c.to)}${c.text.trim() ? `: ${oneLine(c.text)}` : ''}`).join('\n'));
  }
  return `${out.join('\n\n')}\n`;
}

/** 사람이 쓴 문서가 같은 이름으로 있으면 덮어쓰지 않는다. */
export function exportTo(file, cards) {
  if (fs.existsSync(file) && !fs.readFileSync(file, 'utf8').startsWith(MARK)) throw new Error(`같은 이름의 다른 문서가 있어서 쓰지 않았어요: ${file}`);
  fs.writeFileSync(file, toMarkdown(cards));
}
