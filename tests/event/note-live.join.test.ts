/** Pure helpers of the live recording finish: text join with overlap trim, gaps and the part run. */
import { describe, expect, it } from 'bun:test';
import {
  joinPieceTexts,
  missingSeqs,
  trimOverlap,
  unbrokenRun,
} from '../../server/event/note-live.assemble';

describe('trimOverlap', () => {
  it('drops the words of a forced cut that repeat the end of the previous piece', () => {
    expect(trimOverlap('kita bahas anggaran tahun depan', 'tahun depan dan target penjualan')).toBe(
      'dan target penjualan',
    );
  });

  it('ignores case and punctuation when matching the overlap', () => {
    expect(trimOverlap('Anggaran disetujui, Pak Budi.', 'pak budi setuju juga')).toBe(
      'setuju juga',
    );
  });

  it('keeps a single repeated word, which is a real boundary more often than an overlap', () => {
    expect(trimOverlap('itu dari kita.', 'Kita lanjut ke agenda dua.')).toBe(
      'Kita lanjut ke agenda dua.',
    );
  });

  it('keeps everything when nothing repeats', () => {
    expect(trimOverlap('rapat dibuka', 'agenda pertama adalah laporan')).toBe(
      'agenda pertama adalah laporan',
    );
  });

  it('looks no further than eight words back', () => {
    const nine = 'satu dua tiga empat lima enam tujuh delapan sembilan';
    expect(trimOverlap(nine, `${nine} sepuluh`)).toBe(`${nine} sepuluh`);
  });
});

describe('joinPieceTexts', () => {
  it('joins in the given order, trims overlaps and skips blank pieces', () => {
    expect(
      joinPieceTexts([
        'Selamat pagi semua, rapat kita mulai',
        '  ',
        'rapat kita mulai dengan laporan keuangan',
        'Berikutnya soal jadwal.',
      ]),
    ).toBe('Selamat pagi semua, rapat kita mulai dengan laporan keuangan Berikutnya soal jadwal.');
  });

  it('is empty when every piece is empty', () => {
    expect(joinPieceTexts(['', ' '])).toBe('');
    expect(joinPieceTexts([])).toBe('');
  });
});

describe('missingSeqs', () => {
  it('lists the numbers below the count that did not arrive', () => {
    expect(missingSeqs([0, 2, 5], 5)).toEqual([1, 3, 4]);
    expect(missingSeqs([0, 1], 2)).toEqual([]);
    expect(missingSeqs([], 0)).toEqual([]);
  });
});

describe('unbrokenRun', () => {
  it('stops at the first gap from part 0', () => {
    const parts = [0, 1, 2, 4, 5].map((seq) => ({ seq }));
    expect(unbrokenRun(parts).map((p) => p.seq)).toEqual([0, 1, 2]);
  });

  it('is empty when part 0 is missing', () => {
    expect(unbrokenRun([{ seq: 1 }, { seq: 2 }])).toEqual([]);
  });
});
