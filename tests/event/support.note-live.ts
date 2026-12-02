/**
 * Test doubles for live recording suites: the in-memory storage of `support.note-sources.ts`
 * extended with `slice()` and `writer()` (the finish job joins parts through an S3 writer), and
 * byte fixtures for pieces and parts.
 */
import type { Mock } from 'bun:test';
import * as storageMod from '../../server/storage';
import { type FakeStorage, installFakeStorage } from './support.note-sources';

/** A WebM header (EBML magic) followed by `tail`. */
export const webm = (...tail: number[]) => new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...tail]);

/** Joins byte arrays (what the finish job should have written). */
export const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
};

/** Fake storage whose files also support `slice(a, b).bytes()` and `writer()`. */
export function installLiveStorage(): FakeStorage {
  const fake = installFakeStorage();
  const client = {
    write: async (key: string, bytes: Uint8Array) => {
      fake.objects.set(key, bytes);
    },
    file: (key: string) => ({
      exists: async () => fake.objects.has(key),
      bytes: async () => fake.objects.get(key),
      stream: () => new Response(fake.objects.get(key) as BodyInit).body,
      slice: (a: number, b: number) => ({
        bytes: async () => (fake.objects.get(key) ?? new Uint8Array()).slice(a, b),
      }),
      writer: () => {
        const chunks: Uint8Array[] = [];
        return {
          write: (c: Uint8Array) => {
            chunks.push(c);
            return c.byteLength;
          },
          end: async () => {
            fake.objects.set(key, concat(...chunks));
            return 0;
          },
        };
      },
      delete: async () => {
        if (fake.failDelete) throw new Error('boom');
        fake.objects.delete(key);
      },
    }),
  };
  (storageMod.storage as unknown as Mock<() => unknown>).mockImplementation(() => client);
  return fake;
}
