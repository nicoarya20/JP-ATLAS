/** A short silent WAV built in code, used by the connection test of a speech-to-text slot. */

const SAMPLE_RATE = 16_000;
const BITS = 16;
const HEADER_BYTES = 44;
const PCM_FORMAT = 1;
const MONO = 1;

/** A silent 16 kHz mono 16-bit PCM WAV of `seconds` (default 0.5 s). */
export function silentWav(seconds = 0.5): Uint8Array<ArrayBuffer> {
  const samples = Math.round(SAMPLE_RATE * seconds);
  const dataBytes = samples * (BITS / 8);
  const buf = new Uint8Array(new ArrayBuffer(HEADER_BYTES + dataBytes)); // zero-filled = silence
  const v = new DataView(buf.buffer);
  const tag = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  tag(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, PCM_FORMAT, true);
  v.setUint16(22, MONO, true);
  v.setUint32(24, SAMPLE_RATE, true);
  v.setUint32(28, SAMPLE_RATE * (BITS / 8), true);
  v.setUint16(32, BITS / 8, true);
  v.setUint16(34, BITS, true);
  tag(36, 'data');
  v.setUint32(40, dataBytes, true);
  return buf;
}
