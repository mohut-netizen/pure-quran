import { copyTextToClipboard } from './api.js';

const EVERY_AYAH_BASE = 'https://everyayah.com/data';

function pad3(n) {
  return String(n).padStart(3, '0');
}

export function buildEveryAyahUrl(reciter, surah, ayah) {
  const folder = reciter?.everyAyah || 'Alafasy_128kbps';
  return `${EVERY_AYAH_BASE}/${folder}/${pad3(surah)}${pad3(ayah)}.mp3`;
}

/**
 * Strips leading ID3v2 and trailing ID3v1 tags from an MP3 buffer so multiple
 * verse recordings from the same reciter concatenate cleanly into one playable MP3.
 */
function stripMp3Tags(buf) {
  const bytes = new Uint8Array(buf);
  let start = 0;
  let end = bytes.length;

  // ID3v2 header: "ID3" + 2-byte version + 1-byte flags + 4-byte syncsafe size
  if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const flags = bytes[5];
    const size =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    start = 10 + size + ((flags & 0x10) ? 10 : 0);
    if (start > end) start = 0;
  }

  // ID3v1 footer: "TAG" (128 bytes at end)
  if (
    end - start >= 128 &&
    bytes[end - 128] === 0x54 &&
    bytes[end - 127] === 0x41 &&
    bytes[end - 126] === 0x47
  ) {
    end -= 128;
  }

  return bytes.subarray(start, end);
}

/**
 * Fetches ayah MP3(s) from EveryAyah (CORS-enabled) and merges them into a single File.
 */
export async function buildAudioFile({ reciter, items, fileName, onProgress }) {
  const total = items.length;
  const buffers = new Array(total);
  let done = 0;
  const concurrency = 3;

  for (let i = 0; i < total; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (item, offset) => {
        const url = buildEveryAyahUrl(reciter, item.surahNum, item.ayahNum);
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Audio fetch failed (${res.status})`);
        buffers[i + offset] = await res.arrayBuffer();
        done += 1;
        if (onProgress) onProgress(done, total);
      })
    );
  }

  const parts = total === 1 ? buffers : buffers.map((b) => stripMp3Tags(b));
  const blob = new Blob(parts, { type: 'audio/mpeg' });
  return new File([blob], fileName, { type: 'audio/mpeg' });
}

/**
 * Opens native Share Sheet for text when available; otherwise copies to clipboard.
 * Returns 'shared' | 'copied' | 'cancelled'.
 */
export async function shareTextOrCopy({ title, text }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  await copyTextToClipboard(text);
  return 'copied';
}

/**
 * Returns true when the browser supports sharing audio File objects via the native Share Sheet.
 */
export function canShareAudioFiles() {
  if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) {
    return false;
  }
  try {
    const probe = new File([new Uint8Array(0)], 'probe.mp3', { type: 'audio/mpeg' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/**
 * Shares an audio File via native Share Sheet when supported; otherwise downloads it.
 * Returns 'shared' | 'downloaded' | 'cancelled'.
 */
export async function shareAudioFileOrDownload({ file, title }) {
  if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
