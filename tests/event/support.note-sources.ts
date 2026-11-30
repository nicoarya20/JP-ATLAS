/** Test doubles for meeting photo suites: in-memory object storage and byte fixtures. */
import { spyOn } from 'bun:test';
import * as aiResolve from '../../server/ai/ai.resolve';
import * as storageMod from '../../server/storage';

export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
export const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
export const GIF = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 2]);
export const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
export const HEIC = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);

export type FakeStorage = {
  objects: Map<string, Uint8Array>;
  enabled: boolean;
  failDelete: boolean;
  restore(): void;
};

/** Replaces `storage()`/`storageEnabled()` by a Map; no S3 server is needed. */
export function installFakeStorage(): FakeStorage {
  const fake: FakeStorage = {
    objects: new Map(),
    enabled: true,
    failDelete: false,
    restore: () => {},
  };
  const client = {
    write: async (key: string, bytes: Uint8Array) => {
      fake.objects.set(key, bytes);
    },
    file: (key: string) => ({
      exists: async () => fake.objects.has(key),
      bytes: async () => fake.objects.get(key),
      stream: () => new Response(fake.objects.get(key) as BodyInit).body,
      delete: async () => {
        if (fake.failDelete) throw new Error('boom');
        fake.objects.delete(key);
      },
    }),
  };
  const spies = [
    spyOn(storageMod, 'storageEnabled').mockImplementation(() => fake.enabled),
    spyOn(storageMod, 'storage').mockImplementation(() => client as unknown as Bun.S3Client),
    spyOn(aiResolve, 'aiAvailable').mockImplementation(async () => aiState.enabled),
  ];
  fake.restore = () => {
    for (const s of spies) s.mockRestore();
  };
  return fake;
}

/** Toggle for `aiAvailable()` while the fake storage is installed. */
export const aiState = { enabled: true };
