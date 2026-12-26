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
 * Returns true on iOS / iPadOS (including iPadOS desktop UA mode).
 */
export function isIosDevice() {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  );
}

/**
 * Returns true when the browser supports native Share Sheet for text.
 */
export function canShareText() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/**
 * Opens native Share Sheet for text when available; otherwise copies to clipboard.
 * IMPORTANT: Call synchronously inside a click/tap handler (no prior await) so iOS
 * Safari preserves transient user activation.
 * Returns 'shared' | 'copied' | 'cancelled' | 'needs-tap'.
 */
export async function shareTextOrCopy({ title, text, allowCopyFallback = true }) {
  if (canShareText()) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      if (err?.name === 'NotAllowedError' && !allowCopyFallback) {
        return 'needs-tap';
      }
    }
  }
  await copyTextToClipboard(text);
  return 'copied';
}

/**
 * Returns true when the browser supports sharing audio File objects via the native Share Sheet.
 */
export function canShareAudioFiles() {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare === 'function') {
    try {
      // Non-empty minimal MP3 frame header (0-byte probes can return false on iOS WebKit).
      const probe = new File([new Uint8Array([0xff, 0xfb, 0x90, 0x00])], 'probe.mp3', {
        type: 'audio/mpeg',
      });
      if (navigator.canShare({ files: [probe] })) return true;
    } catch {
      // Fall through to iOS capability check below
    }
  }
  // iOS 15+ supports native MP3 sharing via navigator.share({ files }) even if a tiny probe fails.
  return isIosDevice();
}

/**
 * Shares an audio File via native Share Sheet when supported; otherwise downloads it.
 * When allowDownloadFallback is false (native share devices like iOS), NotAllowedError
 * returns 'needs-tap' instead of triggering an unwanted download.
 * Returns 'shared' | 'downloaded' | 'cancelled' | 'needs-tap'.
 */
export async function shareAudioFileOrDownload({
  file,
  title,
  allowDownloadFallback = true,
}) {
  const canTryShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (isIosDevice() || (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })));

  if (canTryShare) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
      if (err?.name === 'NotAllowedError' && !allowDownloadFallback) {
        return 'needs-tap';
      }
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
