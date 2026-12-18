// 보드 AI와의 대화: 말 받기, 대기열, 답하기, 지난 대화.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MODELS, isAsset } from '../model.mjs';
import { DEFAULT_FORMAT } from './format.mjs';
import { writeJson } from './json.mjs';

/** 사용자가 쓴 말 { text, images, docs }. 잘못됐으면 이유(글)를 돌려준다. */
function readWords({ text, images = [], docs = [] }) {
  const valid =
    typeof text === 'string' &&
    Array.isArray(images) &&
    images.every(isAsset) &&
    Array.isArray(docs) &&
    docs.every((doc) => isAsset(doc?.src) && typeof doc.name === 'string');
  if (!valid) return '알 수 없는 말이에요';
  if (!text.trim() && !images.length && !docs.length) return '보낼 말이 없어요';
  return {
    text: text.trim(),
    images,
    // 이름은 AI 안내 문장에 들어가서 한 줄로 짧게 만든다
    docs: docs.map(({ src, name }) => ({ src, name: name.replace(/\s+/g, ' ').trim().slice(0, 100) })),
  };
}

const readId = (id) => (typeof id === 'string' && id ? id : null);

export function openChat({ file, board, assets, snapshots, format, root, ask, broadcast }) {
  const newChat = () => ({ id: randomUUID(), messages: [] });
  const first = newChat();
  // queue: AI가 답하는 동안 사용자가 보낸 말. 답이 끝나면 한꺼번에 이어서 보낸다.
  const state = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : { model: '', current: first.id, queue: [], chats: [first] };
  const currentChat = () => state.chats.find((chat) => chat.id === state.current);
  let answering = null; // 답하는 동안 { controller, doing, since, restart }

  function save() {
    writeJson(file, state);
    broadcast('chat');
  }

  /** 지금 답을 버린다. restart면 "멈췄어요." 없이 곧바로 다시 묻는다. 마지막에 부른 쪽이 이긴다. */
  function cancel(restart) {
    if (!answering) return;
    answering.restart = restart;
    answering.controller.abort();
  }

  /** 한 번 묻고 AI의 말을 돌려준다. 카드 변경은 보드에 넣는다. */
  async function askOnce(turn, messages) {
    const { signal } = turn.controller;
    const progress = (doing) => {
      turn.doing = doing;
      broadcast('chat');
    };
    try {
      const formatText = format.read();
      const tooLong = format.check(formatText); // 파일을 직접 고치면 길어질 수 있다
      if (tooLong) throw new Error(tooLong);
      const { reply, choices, ops } = await ask({
        format: formatText,
        dir: root,
        assets: path.relative(root, assets.dir).replaceAll('\\', '/'),
        signal,
        model: state.model,
        cards: board.read().cards,
        messages,
        onProgress: progress,
        onUsage(usage) {
          state.usage = usage; // 파일에는 답이 끝날 때 같이 저장된다
          broadcast('chat');
        },
      });
      signal.throwIfAborted(); // 답이 막 끝난 순간에 멈췄어도 카드를 바꾸지 않는다
      if (ops.some((op) => op?.set?.src)) progress('그림을 가져오고 있어요');
      const { ready, failed } = await assets.bring(ops, signal);
      const missed = failed.length ? `\n\n그림 ${failed.length}장은 가져오지 못했어요. (${[...new Set(failed)].join(', ')})` : '';
      if (ready.length) snapshots.save('AI가 바꾸기 전', true);
      return { by: 'ai', text: reply + missed, choices, undo: board.applyAi(ready, messages.findLast((m) => m.by === 'me')?.at) };
    } catch (err) {
      return { by: 'ai', text: signal.aborted ? '멈췄어요.' : `답을 받지 못했어요. (${err.message})` };
    }
  }

  /** 지금 대화에 답한다. 대기열이 빌 때까지 이어서 한다. */
  async function answer() {
    const { messages } = currentChat(); // 답하는 동안 대화를 바꿀 수 없고, 고칠 때도 같은 배열을 고친다
    let turn;
    try {
      do {
        turn = { controller: new AbortController(), doing: '보드를 보고 있어요', since: Date.now() };
        answering = turn;
        messages.push(...state.queue.splice(0));
        save();
        const message = await askOnce(turn, messages);
        if (!turn.restart) messages.push(message);
      } while (turn.restart || state.queue.length);
    } finally {
      answering = null;
      save();
    }
  }

  function saveAndAnswer() {
    save();
    if (!answering) answer().catch(console.error);
  }

  /** 화면에서 온 요청. 잘못된 요청이면 이유를 돌려준다. */
  const actions = {
    send({ selected, now, view, at, ...body }) {
      const words = readWords(body);
      if (typeof words === 'string') return words;
      state.queue.push({
        id: randomUUID(),
        by: 'me',
        selected: readId(selected),
        at: readId(at), // 보고 있던 서브보드
        view: view === true, // 방금 찍은 보드 사진이 있다
        ...words,
      });
      if (now && answering) {
        // 바로 멈춰도 쓴 말이 사라지지 않게 대기열이 아니라 대화에 넣는다
        currentChat().messages.push(...state.queue.splice(0));
        cancel(true);
      }
      saveAndAnswer();
    },
    edit({ id, view, at, ...body }) {
      const { messages } = currentChat();
      const index = messages.findLastIndex((m) => m.by === 'me');
      if (index < 0 || messages[index].id !== id) return '마지막에 보낸 말만 고칠 수 있어요';
      const words = readWords(body);
      if (typeof words === 'string') return words;
      const [old, ...answers] = messages.splice(index);
      const changed = answers.flatMap((m) => m.undo ?? []).map((op) => op.id);
      // 또 고쳐도 맨 처음 요청이 바꾼 카드까지 알려 준다
      messages.push({ ...old, ...words, at: readId(at), view: view === true, revised: [...new Set([...(old.revised ?? []), ...changed])] });
      cancel(true);
      saveAndAnswer();
    },
    unqueue({ id }) {
      state.queue = state.queue.filter((m) => m.id !== id);
      save();
    },
    stop() {
      state.queue = []; // 화면이 대기 중이던 말을 입력칸으로 되돌려 놓는다
      cancel(false);
      save();
    },
    new() {
      if (answering) return '답이 끝난 뒤에 해 주세요';
      if (!currentChat().messages.length) return;
      const chat = newChat();
      state.chats.push(chat);
      state.current = chat.id;
      save();
    },
    open({ id }) {
      if (answering) return '답이 끝난 뒤에 해 주세요';
      if (!state.chats.some((chat) => chat.id === id)) return '없는 대화예요';
      state.current = id;
      save();
    },
    format({ text }) {
      if (typeof text !== 'string') return '알 수 없는 형식이에요';
      const problem = format.check(text);
      if (problem) return problem;
      format.write(text);
      broadcast('chat');
    },
    model({ model }) {
      if (!Object.hasOwn(MODELS, model)) return '모르는 모델이에요';
      state.model = model;
      save();
    },
  };

  if (state.queue.length) answer().catch(console.error); // 지난번에 답을 못 받은 말부터 잇는다

  return {
    actions,
    view: () => ({
      model: state.model,
      format: format.read(),
      defaultFormat: DEFAULT_FORMAT,
      current: state.current,
      chats: state.chats.map(({ id, messages }) => ({ id, title: messages[0]?.text.slice(0, 30) || '새 대화' })),
      messages: currentChat().messages,
      queue: state.queue,
      usage: state.usage ?? null,
      doing: answering && { text: answering.doing, since: answering.since },
    }),
    close: () => cancel(false),
  };
}
