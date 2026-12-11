// Browser only. Pulls the speech out of a video file as a small 16 kHz mono WAV (about 32 KB a second, so a
// 90-second clip is ~3 MB instead of a 50 MB video) for lib/ai.ts transcribeBlob. Uses the browser's own
// decoder, so nothing is installed; a file it can't decode throws and the composer says paste it instead.

const RATE = 16_000;
/** OpenAI's 25 MB cap is about 13 minutes of this WAV; stay under it. */
export const MAX_SECONDS = 12 * 60;

export async function speechWav(src: Blob): Promise<{ wav: Blob; seconds: number }> {
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await src.arrayBuffer());
  } catch {
    throw new Error('Couldn’t read the sound from this file. Paste the transcript or upload the .srt instead.');
  } finally {
    ctx.close().catch(() => {});
  }
  if (decoded.duration > MAX_SECONDS) throw new Error(`This video is over ${MAX_SECONDS / 60} minutes, too long to transcribe here.`);
  // One output channel: the browser mixes stereo down to mono while resampling.
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * RATE), RATE);
  const node = off.createBufferSource();
  node.buffer = decoded;
  node.connect(off.destination);
  node.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  return { wav: encodeWav(pcm), seconds: decoded.duration };
}

function encodeWav(pcm: Float32Array): Blob {
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, RATE, true); out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  text(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const v = Math.max(-1, Math.min(1, pcm[i]));
    out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([out.buffer], { type: 'audio/wav' });
}
