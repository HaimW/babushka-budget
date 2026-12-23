// Builds and checks backup files. The records themselves are checked by the shared validator.
import { dateKey, isDateKey, isValidData } from './budget.js';

const APP = 'babushka-budget';
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export function buildBackup(data, now) {
  const time = [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, '0')).join('');
  return {
    name: `${APP}-backup-${dateKey(now)}-${time}.json`,
    content: JSON.stringify({ app: APP, exportedOn: dateKey(now), ...data }, null, 2),
  };
}

/** Returns { data, exportedOn } or { error: 'badFile' }. The first bad record rejects the whole file. */
export function readBackup(content) {
  const bad = { error: 'badFile' };
  // Characters never outnumber bytes, so this cannot reject a file under the limit.
  if (content.length > MAX_BACKUP_BYTES) return bad;
  let file;
  try {
    file = JSON.parse(content);
  } catch {
    return bad;
  }
  if (file === null || typeof file !== 'object') return bad;
  const { app, exportedOn, ...data } = file;
  if (app !== APP || !isDateKey(exportedOn) || !isValidData(data)) return bad;
  return { data, exportedOn };
}
