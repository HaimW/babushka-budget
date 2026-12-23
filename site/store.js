// Reads and writes localStorage. Everything sits under one key, so a save fully succeeds or
// leaves the old data. Other sites share this storage: touch only these keys.
import { isValidData, readData } from './budget.js';

export const DATA_KEY = 'babushka-budget:data';
export const LANG_KEY = 'babushka-budget:lang';
export const BACKGROUND_KEY = 'babushka-budget:background';
export const SIZE_KEY = 'babushka-budget:size';
export const SOUND_KEY = 'babushka-budget:sound';

/** `getStorage` is a function because reading window.localStorage can itself throw. */
export function createStore(getStorage, getNow = () => new Date()) {
  /** { status: 'empty' | 'ok' | 'unreadable', data } */
  function load() {
    try {
      const raw = getStorage().getItem(DATA_KEY);
      if (raw === null) return { status: 'empty', data: null };
      const data = readData(JSON.parse(raw), getNow());
      if (data) return { status: 'ok', data };
    } catch {
      // Blocked storage or broken JSON: unreadable either way.
    }
    return { status: 'unreadable', data: null };
  }

  function write(data) {
    if (!isValidData(data)) return { error: 'saveFailed' };
    try {
      getStorage().setItem(DATA_KEY, JSON.stringify(data));
      return { data };
    } catch {
      return { error: 'saveFailed' };
    }
  }

  /** Applies `change` to what is stored right now, so another tab's save is never overwritten. */
  function update(change) {
    const { status, data } = load();
    if (status === 'unreadable') return { error: 'unreadable' };
    const result = change(data);
    if (result.error) return result;
    return { ...result, ...write(result.data) };
  }

  /** Discards unreadable data. Refuses if another tab has repaired it since she was asked. */
  function startOver() {
    if (load().status !== 'unreadable') return { error: 'changed' };
    try {
      getStorage().removeItem(DATA_KEY);
      return {};
    } catch {
      return { error: 'saveFailed' };
    }
  }

  // Her choices of language, background, text size and sound. Losing one is harmless, so failures are ignored.
  function loadChoice(key) {
    try {
      return getStorage().getItem(key);
    } catch {
      return null;
    }
  }

  function saveChoice(key, value) {
    try {
      getStorage().setItem(key, value);
    } catch {
      // The page still switches; only the memory of the choice is lost.
    }
  }

  /** `replace` is for a confirmed import only: it overwrites whatever is stored. */
  return { load, update, replace: write, startOver, loadChoice, saveChoice };
}
