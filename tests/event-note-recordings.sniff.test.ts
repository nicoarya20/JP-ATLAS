/** MP3 sniffing of the minutes recordings: ID3 or a plausible MPEG frame header, nothing else. */
import { describe, expect, test } from 'bun:test';
import { sniffAudio } from '../server/event/note-recordings.storage';

describe('sniffAudio mp3', () => {
  test('accepts an MPEG1 Layer3 frame header (FF FB 90 00)', () => {
    expect(sniffAudio(new Uint8Array([0xff, 0xfb, 0x90, 0x00]))).toBe('mp3');
  });

  test('rejects random FF FF FF FF (reserved layer/bitrate/rate bits)', () => {
    expect(sniffAudio(new Uint8Array([0xff, 0xff, 0xff, 0xff]))).toBeNull();
  });

  test('rejects reserved version, reserved layer, bad bitrate and bad sample rate', () => {
    expect(sniffAudio(new Uint8Array([0xff, 0xeb, 0x90, 0x00]))).toBeNull();
    expect(sniffAudio(new Uint8Array([0xff, 0xf9, 0x90, 0x00]))).toBeNull();
    expect(sniffAudio(new Uint8Array([0xff, 0xfb, 0xf0, 0x00]))).toBeNull();
    expect(sniffAudio(new Uint8Array([0xff, 0xfb, 0x9c, 0x00]))).toBeNull();
  });

  test('still accepts an ID3 tag', () => {
    expect(sniffAudio(new TextEncoder().encode('ID3\x04\x00\x00'))).toBe('mp3');
  });
});
