/**
 * Deletes files nobody uses: sent but never attached, or belonging to something that was removed.
 * SQL cannot do it, deleting the row leaves the file in the storage.
 */
import { asService, broken, isRecord, removeFiles } from '../_shared/db.ts';
import { forClock } from '../_shared/http.ts';

/** The storage takes up to 1000 names in one request. */
const BATCH = 500;
const RUN_MS = 50_000;

interface StoredFile {
  bucket: string;
  path: string;
}

/** A whole file name and nothing that could be read as a folder. */
function readFile(raw: unknown): StoredFile | null {
  if (!isRecord(raw) || typeof raw.bucket !== 'string' || typeof raw.path !== 'string') return null;
  const parts = raw.path.split('/');
  return /^[\w-]+$/.test(raw.bucket) && parts.every((part) => part !== '' && part !== '.' && part !== '..')
    ? { bucket: raw.bucket, path: raw.path }
    : null;
}

export default forClock(async () => {
  const until = Date.now() + RUN_MS;
  const seen = new Set<string>();
  let removed = 0;
  while (Date.now() < until) {
    const answer = await asService('edge_files_take', { p: { limit: BATCH } });
    const raw = isRecord(answer) ? answer.files : null;
    if (!Array.isArray(raw)) throw broken('the database gave no list of files');
    const files = raw.map(readFile).filter((file) => file !== null).filter(({ bucket, path }) => !seen.has(`${bucket}/${path}`));
    if (files.length < raw.length) console.error('skipped', raw.length - files.length, 'unreadable or repeated files');
    if (!files.length) break;

    const buckets = new Map<string, StoredFile[]>();
    for (const file of files) {
      seen.add(`${file.bucket}/${file.path}`);
      buckets.set(file.bucket, [...(buckets.get(file.bucket) ?? []), file]);
    }
    for (const [bucket, group] of buckets) {
      await removeFiles(bucket, group.map(({ path }) => path));
      // Only what is really gone. A file that was not there any more counts as gone.
      await asService('edge_files_done', { p: { files: group } });
      removed += group.length;
    }
    if (raw.length < BATCH) break;
  }
  return { removed };
});
