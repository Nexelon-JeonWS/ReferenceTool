// 마지막 답 아래에 뜨는 단추.
import { Undo2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { say } from '@/lib/draft';
import { edit } from '@/lib/history';
import type { Message } from '@/lib/talk';

/** AI가 물은 것에 고르는 단추. 한 번만 보낸다. */
export function Choices({ choices }: { choices: string[] }) {
  const [sent, setSent] = useState(false);
  const choose = async (text: string) => {
    setSent(true);
    if (!(await say({ text }))) setSent(false);
  };
  return (
    <div className="grid justify-items-start gap-1.5">
      {choices.map((choice) => (
        <Button
          key={choice}
          variant="outline"
          className="h-auto min-h-9 border-primary/40 py-1.5 text-left break-keep whitespace-normal text-accent-foreground hover:bg-accent"
          disabled={sent}
          onClick={() => choose(choice)}
        >
          {choice}
        </Button>
      ))}
    </div>
  );
}

export function UndoCards({ undo }: { undo: NonNullable<Message['undo']> }) {
  const [done, setDone] = useState(false);
  const run = () => {
    edit(undo);
    setDone(true);
  };
  return (
    <Button variant="outline" className="self-start" disabled={done} onClick={run}>
      <Undo2 /> 카드 {undo.length}장 바꾼 것 되돌리기
    </Button>
  );
}
