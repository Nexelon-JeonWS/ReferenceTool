import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Board } from './board/Board';
import { BoardMenu } from './board/BoardMenu';
import { BoardPath } from './board/BoardPath';
import { Toolbar } from './board/Toolbar';
import { ChatPanel } from './chat/ChatPanel';
import { board, showStatus } from './lib/board';
import { loadChat } from './lib/chat';
import { isSaving, loadBoard } from './lib/save';
import { talk } from './lib/talk';

function useServer() {
  useEffect(() => {
    loadBoard();
    loadChat(); // 실시간 연결(events)이 늦거나 막혀도 화면은 채운다
    const events = new EventSource('/events');
    events.onopen = () => {
      loadBoard(); // 서버가 꺼졌다 켜진 뒤에도 다시 맞춘다
      loadChat();
    };
    events.addEventListener('board', loadBoard);
    events.addEventListener('chat', loadChat);
    events.onerror = () => showStatus('서버와 끊겼어요. 보드 서버가 켜져 있는지 보세요.');
    const ask = (e: BeforeUnloadEvent) => {
      if (isSaving() || talk.get().sending.length) e.preventDefault(); // 저장하거나 보내기 전에 닫으면 물어본다
    };
    addEventListener('beforeunload', ask);
    return () => {
      events.close();
      removeEventListener('beforeunload', ask);
    };
  }, []);
}

export function App() {
  useServer();
  const [chatOpen, setChatOpen] = useState(true);
  const status = board.use((s) => s.status);
  const loaded = board.use((s) => s.loaded);
  return (
    <div className="flex h-dvh overflow-hidden">
      <main className="relative min-w-0 flex-1" aria-label="보드">
        {loaded && <Board />}
        <div role="status" className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center px-4">
          <AnimatePresence>
            {status && (
              <motion.p
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="rounded-xl bg-destructive px-4 py-2 text-white shadow-lg"
              >
                {status}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <BoardMenu />
        <BoardPath />
        <Toolbar chatOpen={chatOpen} toggleChat={() => setChatOpen(!chatOpen)} />
      </main>
      <ChatPanel open={chatOpen} />
    </div>
  );
}
