import { copyTextToClipboard } from './api.js';
import { SURAHS } from './meta.js';

const EVERY_AYAH_BASE = 'https://everyayah.com/data';

function pad3(n) {
  return String(n).padStart(3, '0');
}

export function buildEveryAyahUrl(reciter, surah, ayah) {
  const folder = reciter?.everyAyah || 'Alafasy_128kbps';
  return `${EVERY_AYAH_BASE}/${folder}/${pad3(surah)}${pad3(ayah)}.mp3`;
}

/** The address that opens the app at a verse: …/pure-quran/#2/255 */
export function buildVerseLink(surah, ayah) {
  return new URL(`./#${surah}/${ayah}`, window.location.href).href;
}

/**
 * The verse the page was opened at with a shared link, or null. The address is cleaned, so that
 * reloading later returns to where the reader was instead.
 */
export function takeLinkedVerse() {
  const match = window.location.hash.match(/^#(\d{1,3})\/(\d{1,3})$/);
  if (!match) return null;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  const surah = Number(match[1]);
  const ayah = Number(match[2]);
  return ayah >= 1 && ayah <= (SURAHS[surah - 1]?.v || 0) ? { surah, ayah } : null;
}

const MPEG1_L3_BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const MPEG2_L3_BITRATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const SAMPLE_RATES = {
  3: [44100, 48000, 32000, 0], // MPEG-1
  2: [22050, 24000, 16000, 0], // MPEG-2
  0: [11025, 12000, 8000, 0],  // MPEG-2.5
};

function parseMpegFrame(bytes, offset) {
  if (offset + 4 > bytes.length) return null;
  const b0 = bytes[offset];
  const b1 = bytes[offset + 1];
  const b2 = bytes[offset + 2];
  const b3 = bytes[offset + 3];
  if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return null;

  const verBits = (b1 >> 3) & 3;
  const layerBits = (b1 >> 1) & 3;
  if (verBits === 1 || layerBits !== 1) return null; // Layer III only

  const noCrc = b1 & 1;
  const brIdx = (b2 >> 4) & 0x0f;
  const srIdx = (b2 >> 2) & 0x03;
  const padding = (b2 >> 1) & 1;
  const chanMode = (b3 >> 6) & 3;

  const bitrates = verBits === 3 ? MPEG1_L3_BITRATES : MPEG2_L3_BITRATES;
  const bitrate = bitrates[brIdx] || 0;
  const sampleRate = SAMPLE_RATES[verBits]?.[srIdx] || 0;
  if (!bitrate || !sampleRate) return null;

  const coef = verBits === 3 ? 144 : 72;
  const frameLen = Math.floor((coef * bitrate * 1000) / sampleRate) + padding;
  const isMono = chanMode === 3;
  const sideInfoLen = verBits === 3 ? (isMono ? 17 : 32) : (isMono ? 9 : 17);
  const headerLen = noCrc ? 4 : 6;
  const xingOffset = headerLen + sideInfoLen;

  return {
    verBits,
    brIdx,
    srIdx,
    bitrate,
    sampleRate,
    chanMode,
    sideInfoLen,
    xingOffset,
    frameLen,
    samplesPerFrame: verBits === 3 ? 1152 : 576,
  };
}

function matchTag4(bytes, offset, tag) {
  if (offset < 0 || offset + 4 > bytes.length) return false;
  return (
    bytes[offset] === tag.charCodeAt(0) &&
    bytes[offset + 1] === tag.charCodeAt(1) &&
    bytes[offset + 2] === tag.charCodeAt(2) &&
    bytes[offset + 3] === tag.charCodeAt(3)
  );
}

function isVbrMetadataFrame(bytes, offset, info) {
  if (matchTag4(bytes, offset + info.xingOffset, 'Xing')) return true;
  if (matchTag4(bytes, offset + info.xingOffset, 'Info')) return true;
  if (matchTag4(bytes, offset + 36, 'VBRI')) return true;
  return false;
}

/**
 * Strips leading ID3v2 tags, trailing ID3v1/APEv2 tags, and any leading
 * Xing/Info/VBRI metadata frame so concatenated verse MP3s contain only
 * clean audio frames.
 */
function stripMp3TagsAndMeta(buf) {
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
    start = 10 + size + (flags & 0x10 ? 10 : 0);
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

  // APEv2 footer: "APETAGEX" (32-byte footer containing tag size)
  if (end - start >= 32 && matchTag4(bytes, end - 32, 'APET') && matchTag4(bytes, end - 28, 'AGEX')) {
    const apeSize =
      bytes[end - 20] |
      (bytes[end - 19] << 8) |
      (bytes[end - 18] << 16) |
      (bytes[end - 17] << 24);
    const apeFlags =
      bytes[end - 12] |
      (bytes[end - 11] << 8) |
      (bytes[end - 10] << 16) |
      (bytes[end - 9] << 24);
    const hasHeader = (apeFlags & 0x80000000) !== 0;
    const totalApe = apeSize + (hasHeader ? 32 : 0);
    if (totalApe > 0 && end - totalApe >= start) {
      end -= totalApe;
    }
  }

  // Skip leading junk or Xing/Info/VBRI frames so stale verse-1 durations aren't kept
  let pos = start;
  let guard = 0;
  while (pos + 4 <= end && guard < 2048) {
    const info = parseMpegFrame(bytes, pos);
    if (!info || pos + info.frameLen > end) {
      pos += 1;
      guard += 1;
      continue;
    }
    if (isVbrMetadataFrame(bytes, pos, info)) {
      pos += info.frameLen;
      guard = 0;
      continue;
    }
    break;
  }

  return bytes.subarray(pos, end);
}

/**
 * Walks clean MPEG Layer III parts and returns total frame count, byte length,
 * sampled 100-entry TOC ratios, and first frame format.
 */
function analyzeMergedMp3Parts(parts) {
  let firstInfo = null;
  let totalAudioBytes = 0;
  const frameOffsets = [];

  for (const part of parts) {
    let pos = 0;
    while (pos + 4 <= part.length) {
      const info = parseMpegFrame(part, pos);
      if (!info || pos + info.frameLen > part.length) {
        pos += 1;
        continue;
      }
      if (!firstInfo) firstInfo = info;
      frameOffsets.push(totalAudioBytes + pos);
      pos += info.frameLen;
    }
    totalAudioBytes += part.length;
  }

  return {
    firstInfo,
    totalFrames: frameOffsets.length,
    totalAudioBytes,
    frameOffsets,
  };
}

function writeU32BE(out, offset, value) {
  out[offset] = (value >>> 24) & 0xff;
  out[offset + 1] = (value >>> 16) & 0xff;
  out[offset + 2] = (value >>> 8) & 0xff;
  out[offset + 3] = value & 0xff;
}

/**
 * Builds a LAME-compatible Xing VBR header frame with accurate total frames,
 * total byte count, and 100-entry seek TOC so WhatsApp, iMessage, iOS QuickLook,
 * and desktop players report the true merged duration and scrub cleanly.
 */
function buildXingHeaderFrame(analysis) {
  const { firstInfo, totalFrames, totalAudioBytes, frameOffsets } = analysis;
  if (!firstInfo || totalFrames === 0) return null;

  const { verBits, srIdx, chanMode, sampleRate } = firstInfo;
  const isMono = chanMode === 3;
  const sideInfoLen = verBits === 3 ? (isMono ? 17 : 32) : (isMono ? 9 : 17);
  const xingOffset = 4 + sideInfoLen;
  const minLen = xingOffset + 120; // "Xing"(4) + flags(4) + frames(4) + bytes(4) + TOC(100) + spare

  const bitrates = verBits === 3 ? MPEG1_L3_BITRATES : MPEG2_L3_BITRATES;
  const coef = verBits === 3 ? 144 : 72;

  // Pick a bitrate index big enough to hold the Xing payload cleanly (prefer matching firstInfo)
  let brIdx = firstInfo.brIdx;
  let frameLen = Math.floor((coef * bitrates[brIdx] * 1000) / sampleRate);
  if (frameLen < minLen) {
    brIdx = bitrates.findIndex((br) => br > 0 && Math.floor((coef * br * 1000) / sampleRate) >= minLen);
    if (brIdx < 1) return null;
    frameLen = Math.floor((coef * bitrates[brIdx] * 1000) / sampleRate);
  }

  const totalBytes = frameLen + totalAudioBytes;
  const frame = new Uint8Array(frameLen);

  // MPEG Layer III header (no CRC, no padding)
  frame[0] = 0xff;
  frame[1] = 0xe0 | (verBits << 3) | (1 << 1) | 1;
  frame[2] = (brIdx << 4) | (srIdx << 2);
  frame[3] = chanMode << 6;

  // Xing tag + flags (FRAMES | BYTES | TOC = 0x07)
  frame[xingOffset] = 0x58;     // 'X'
  frame[xingOffset + 1] = 0x69; // 'i'
  frame[xingOffset + 2] = 0x6e; // 'n'
  frame[xingOffset + 3] = 0x67; // 'g'
  writeU32BE(frame, xingOffset + 4, 0x07);
  writeU32BE(frame, xingOffset + 8, totalFrames);
  writeU32BE(frame, xingOffset + 12, totalBytes);

  // 100-entry seek TOC (offset relative to start of Xing frame, scaled 0..255)
  const tocStart = xingOffset + 16;
  for (let i = 0; i < 100; i += 1) {
    const idx = Math.min(totalFrames - 1, Math.floor((i * totalFrames) / 100));
    const bytePos = frameLen + frameOffsets[idx];
    const scaled = Math.min(255, Math.floor((bytePos / totalBytes) * 256));
    frame[tocStart + i] = scaled;
  }

  return frame;
}

/**
 * Fetches ayah MP3(s) from EveryAyah (CORS-enabled) and merges them into a single File
 * with a fresh Xing VBR header so duration and scrubbing are accurate everywhere.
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

  let parts;
  if (total === 1) {
    parts = buffers;
  } else {
    const stripped = buffers.map((b) => stripMp3TagsAndMeta(b));
    const analysis = analyzeMergedMp3Parts(stripped);
    const xingFrame = buildXingHeaderFrame(analysis);
    parts = xingFrame ? [xingFrame, ...stripped] : stripped;
  }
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

  downloadFile(file);
  return 'downloaded';
}

export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
