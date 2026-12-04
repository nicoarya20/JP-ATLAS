import type { AssistantLink } from './assistant.dto';

/** An item present in the facts handed to the model; `number` is the task's per-org number used by its route. */
export type AssistantFact = {
  kind: 'task' | 'project';
  id: string;
  label: string;
  number?: number;
};

/** Answer text cleaned of markers plus the links to the items it really mentions. */
export type LinkedAnswer = { text: string; links: AssistantLink[] };

const MARKER = /\[\[(tugas|proyek):([^\]\s]*)\]\]/g;
const KIND_BY_WORD = { tugas: 'task', proyek: 'project' } as const;

/** Characters that may sit between a title and its marker: markdown emphasis, quotes, brackets, separators. */
const AROUND_BEFORE = /[\s*_"'`()[\]:–—-]+$/;
const AROUND_AFTER = /^[\s*_"'`()[\]:–—-]+/;

/** Builds the app href of a fact, or null when its route cannot be formed. */
function hrefOf(f: AssistantFact): string | null {
  if (f.kind === 'project') return `/app/projects/${encodeURIComponent(f.id)}`;
  return f.number === undefined ? null : `/app/tasks/${f.number}`;
}

/** Whether the text right before or after a marker already is the label (the model wrote the title next to it). */
function labelBeside(before: string, after: string, label: string): boolean {
  const want = label.trim().toLowerCase();
  if (!want) return false;
  return (
    before.replace(AROUND_BEFORE, '').toLowerCase().endsWith(want) ||
    after.replace(AROUND_AFTER, '').toLowerCase().startsWith(want)
  );
}

/**
 * Replaces known `[[tugas:ID]]`/`[[proyek:ID]]` markers with their label, strips unknown ones, and lists unique
 * links. A marker stands in for the title: when the title already sits right before or after it, the marker
 * is only dropped, so the title is not written twice.
 */
export function resolveLinks(answer: string, facts: AssistantFact[]): LinkedAnswer {
  const byKey = new Map(facts.map((f) => [`${f.kind}:${f.id}`, f]));
  const links = new Map<string, AssistantLink>();
  const text = answer
    .replace(MARKER, (m, word: 'tugas' | 'proyek', id: string, offset: number) => {
      const kind = KIND_BY_WORD[word];
      const fact = byKey.get(`${kind}:${id}`);
      const href = fact ? hrefOf(fact) : null;
      if (!fact || !href) return '';
      links.set(`${kind}:${id}`, { kind, id, label: fact.label, href });
      const before = answer.slice(0, offset);
      const after = answer.slice(offset + m.length);
      return labelBeside(before, after, fact.label) ? '' : fact.label;
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/ +([.,;:!?])/g, '$1');
  return { text, links: [...links.values()] };
}

const MARKER_OPEN = '[[';
/** A list line start ("- ", "1. ", or the bullet so far): its title may follow the marker, so the line is held whole. */
const LIST_LINE = /^\s*(?:[-*•]|\d+[.)]?)(?:\s|$)/;

/**
 * Splits streamed text into a part safe to send and a tail to hold. A line that has a marker (or is a list
 * item) is held until its newline, so `resolveLinks` sees the title on both sides of the marker.
 */
export function splitPending(buf: string): [string, string] {
  const start = buf.lastIndexOf('\n') + 1;
  const line = buf.slice(start);
  if (line.includes(MARKER_OPEN) || LIST_LINE.test(line)) return [buf.slice(0, start), line];
  return buf.endsWith('[') ? [buf.slice(0, -1), '['] : [buf, ''];
}
