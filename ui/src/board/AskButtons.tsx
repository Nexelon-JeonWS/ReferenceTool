import { Group, Lightbulb, ScrollText, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { board, isCard } from '@/lib/board';
import { say } from '@/lib/send';

const ASKS: [label: string, text: string, Icon: LucideIcon, least: number][] = [
  ['묶기', '고른 카드를 비슷한 것끼리 구역으로 묶어 줘', Group, 2],
  ['요약', '고른 카드의 핵심만 메모 한 장으로 요약해 줘', ScrollText, 1],
  ['더 내기', '고른 카드에 이어지는 아이디어를 세 개 더 내 줘', Lightbulb, 1],
];

/** 고른 카드로 AI에게 바로 시키는 단추 */
export function AskButtons() {
  const count = board.use((s) => s.selected.filter((id) => isCard(s.cards[id])).length);
  const [busy, setBusy] = useState(false);
  if (!count) return null;

  const ask = (text: string) => {
    say(text);
    // 이어 누른 것이 또 가지 않게 잠깐 막는다
    setBusy(true);
    setTimeout(setBusy, 1000, false);
  };
  return (
    <>
      {ASKS.filter(([, , , least]) => count >= least).map(([label, text, Icon]) => (
        <Button key={label} variant="ghost" size="sm" className="px-1.5" title={`AI에게: ${text}`} disabled={busy} onClick={() => ask(text)}>
          <Icon className="text-primary" /> {label}
        </Button>
      ))}
    </>
  );
}
