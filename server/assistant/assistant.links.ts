import type { AssistantLink } from './assistant.dto';

/** An item present in the facts handed to the model; `number` is the task's per-org number used by its route. */
export type AssistantFact = {
  kind: 'task' | 'project';
  id: string;
  label: string;
  number?: number;
  /** Task only: its project, whose link is added with the task's own. */
  projectId?: string;
};

/** Answer text cleaned of markers plus the links to the items it really mentions. */
export type LinkedAnswer = { text: string; links: AssistantLink[] };

const MARKER = /\[\[(tugas|proyek):([^\]\s]*)\]\]/g;
/** Paired bold/underline the chat cannot render (plain text): `**x**`, `__x__`, `***x***`; lone `2**3` stays. */
const EMPHASIS = /(?<![\w*_])(\*{2,3}|_{2,3})(?=[^\s*_])(.+?)(?<=[^\s*_])\1/g;
/** Any bold/underline delimiter; an odd count on a line means a pair may still be open. */
const EMPHASIS_MARK = /\*\*|__/g;
const KIND_BY_WORD = { tugas: 'task', proyek: 'project' } as const;

/** Characters that may sit between a title and its marker: markdown emphasis, quotes, brackets, separators. */
const AROUND_BEFORE = /[\s*_"'`()[\]:–—-]+$/;
const AROUND_AFTER = /^[\s*_"'`()[\]:–—-]+/;

/** Builds the app href of a fact, or null when its route cannot be formed. */
function hrefOf(f: AssistantFact): string | null {
  if (f.kind === 'project') return `/app/projects/${encodeURIComponent(f.id)}`;
  return f.number === undefined ? null : `/app/tasks/${f.number}`;
}

/** A label as shown, in the text and on its chip: a single final period goes ("..." and inner dots like "p.m." stay). */
const shownLabel = (label: string): string => (/[^.]\.$/.test(label) ? label.slice(0, -1) : label);

/** Adds the link of a resolved task's project right after the task (once: the map dedupes), written by the model or not. */
function addProjectLink(
  links: Map<string, AssistantLink>,
  fact: AssistantFact,
  byKey: Map<string, AssistantFact>,
): void {
  if (fact.kind !== 'task' || !fact.projectId) return;
  const key = `project:${fact.projectId}`;
  const project = byKey.get(key);
  const href = project ? hrefOf(project) : null;
  if (!project || !href || links.has(key)) return;
  links.set(key, { kind: 'project', id: project.id, label: shownLabel(project.label), href });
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
export function resolveLinks(
  rawAnswer: string,
  facts: AssistantFact[],
  /** Text of the current line already sent to the client; a title that ends it counts as written. */
  sentTail = '',
): LinkedAnswer {
  // Only what the model wrote is stripped (labels are inserted afterwards, so `__init__` in a title survives).
  const answer = rawAnswer.replace(EMPHASIS, '$2');
  const byKey = new Map(facts.map((f) => [`${f.kind}:${f.id}`, f]));
  const links = new Map<string, AssistantLink>();
  const text = answer
    .replace(MARKER, (m, word: 'tugas' | 'proyek', id: string, offset: number) => {
      const kind = KIND_BY_WORD[word];
      const fact = byKey.get(`${kind}:${id}`);
      const href = fact ? hrefOf(fact) : null;
      if (!fact || !href) return '';
      const shown = shownLabel(fact.label);
      links.set(`${kind}:${id}`, { kind, id, label: shown, href });
      addProjectLink(links, fact, byKey);
      const before = sentTail + answer.slice(0, offset);
      const after = answer.slice(offset + m.length);
      if (labelBeside(before, after, fact.label)) return '';
      // A single final period ("Swagger).", "desa.") would double the sentence's own punctuation: drop it; "..." stays.
      return shown;
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/ +([.,;:!?])/g, '$1');
  // A marker that opens the line and was dropped (title follows) must not leave its space as an indent.
  const opensLine = sentTail === '' && answer.startsWith(MARKER_OPEN);
  return { text: opensLine ? text.replace(/^[ \t]+/, '') : text, links: [...links.values()] };
}

const MARKER_OPEN = '[[';
/** Most characters of the sent line kept to look for a title before a marker. */
export const SENT_TAIL_MAX = 300;

/** The part of `sent + text` after its last newline, capped: what the client sees on the line being written. */
export function lineTail(sent: string, text: string): string {
  const all = sent + text;
  return all.slice(all.lastIndexOf('\n') + 1).slice(-SENT_TAIL_MAX);
}

/**
 * Splits streamed text into a part safe to send and a tail to hold. A line that has a marker is held until
 * its newline, so `resolveLinks` sees the title after the marker; the title before it comes from `lineTail`.
 */
export function splitPending(buf: string): [string, string] {
  const start = buf.lastIndexOf('\n') + 1;
  const line = buf.slice(start);
  const openPair = (line.match(EMPHASIS_MARK)?.length ?? 0) % 2 === 1;
  if (line.includes(MARKER_OPEN) || openPair) return [buf.slice(0, start), line];
  // A trailing `[`, `*` or `_` may be half of a marker or of `**`/`__`: hold it until the next chunk.
  const open = /[[*_]+$/.exec(buf)?.[0] ?? '';
  return open ? [buf.slice(0, -open.length), open] : [buf, ''];
}
