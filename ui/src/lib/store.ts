import { useSyncExternalStore } from 'react';

/** 화면 밖에서도 읽고 쓰는 작은 상태. */
export function createStore<T extends object>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    get: () => state,
    set(patch: Partial<T>) {
      state = { ...state, ...patch };
      for (const listener of listeners) listener();
    },
    /** select는 같은 상태에서 같은 값을 돌려줘야 한다 (새 배열을 만들지 않는다). */
    use: <S>(select: (state: T) => S) => useSyncExternalStore(subscribe, () => select(state)),
  };
}
