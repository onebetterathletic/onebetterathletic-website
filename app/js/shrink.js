// Makes a filmed clip small enough to send, on the phone itself: up to a minute, 720p, no sound.
// The new file starts clean, so hidden details such as where it was filmed don't come along.
import { CLIP } from './core.js';

const LONG = 1280, FPS = 30, BITS = 2500000;
const even = n => Math.max(2, Math.round(n / 2) * 2);
let tools = null;
const load = () => tools ||= import('./clip-tools.js').catch(e => { tools = null; throw e; });
/** Fetches the video tools ahead of time, so the wait after picking a clip is shorter. */
export const warmUp = () => { load().catch(() => {}); };

/**
 * file: what they filmed or picked. start: where the minute begins, in seconds. progress(0 to 1).
 * Returns { blob, type, secs, thumb }. Throws a sentence they can act on.
 */
export async function shrink(file, { start = 0, progress = () => {}, signal } = {}) {
  let t;
  try { t = await load(); } catch { throw new Error('No connection right now. Your clip is still on your phone, so try again in a minute.'); }
  const input = new t.Input({ source: new t.BlobSource(file), formats: [t.MP4, t.QTFF, t.WEBM] });
  let track, first, length, w, h;
  try {
    track = await input.getPrimaryVideoTrack();
    first = await track.getFirstTimestamp();
    length = await track.computeDuration() - first;
    [w, h] = [await track.getDisplayWidth(), await track.getDisplayHeight()];
  } catch { throw new Error('That file didn’t open as a video. Try another one.'); }
  const secs = Math.min(CLIP.secs, length - start), from = first + start;
  if (!(secs > 0)) throw new Error('That clip is empty. Try another one.');
  const k = Math.min(1, LONG / Math.max(w, h)), size = { width: even(w * k), height: even(h * k) };
  const opens = await track.canDecode().catch(() => false), codec = opens && (await Promise.all(['avc', 'vp9'].map(c => t.canEncodeVideo(c, { ...size, bitrate: BITS }).then(ok => ok && c, () => false)))).find(Boolean);
  const thumb = opens ? await picture(t, track, w, from + secs * 0.4) : '';
  const run = async video => {
    const output = new t.Output({ format: new t.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new t.BufferTarget() });
    const c = await t.Conversion.init({ input, output, tracks: 'primary', trim: { start: from, end: from + secs }, audio: { discard: true }, tags: {}, video, showWarnings: false });
    if (!c.isValid) throw new Error('not possible');
    c.onProgress = p => progress(p);
    signal?.addEventListener('abort', () => c.cancel(), { once: true });
    await c.execute();
    return new Blob([output.target.buffer], { type: 'video/mp4' });
  };
  let blob = null;
  if (codec) blob = await run({ ...size, fit: 'contain', codec, bitrate: BITS, frameRate: FPS, keyFrameInterval: 1, allowTransformationMetadata: false }).catch(e => { console.warn('Could not shrink it', e); return null; });
  if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
  // An older phone can't make it smaller, but it can still cut it to length and take the sound out.
  blob ||= await run({}).catch(e => { console.warn('Could not copy it', e); return null; });
  if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
  if (!blob) throw new Error('This phone couldn’t get that clip ready. Try filming it again.');
  if (blob.size > CLIP.bytes) throw new Error('That clip is too big for this phone to send. Film a shorter one, about 20 seconds.');
  return { blob, type: 'video/mp4', secs, thumb };
}
/** A still from the middle of the set, for the list. */
async function picture(t, track, w, at) {
  try {
    const { canvas } = await new t.CanvasSink(track, { width: Math.min(320, w) }).getCanvas(at), c = document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0);
    const out = c.toDataURL('image/jpeg', 0.7);
    return out.length < 90000 ? out : c.toDataURL('image/jpeg', 0.4);
  } catch { return ''; }
}
