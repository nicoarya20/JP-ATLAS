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

/** Builds the app href of a fact, or null when its route cannot be formed. */
function hrefOf(f: AssistantFact): string | null {
  if (f.kind === 'project') return `/app/projects/${encodeURIComponent(f.id)}`;
  return f.number === undefined ? null : `/app/tasks/${f.number}`;
}

/** Replaces known `[[tugas:ID]]`/`[[proyek:ID]]` markers with their label, strips unknown ones, and lists unique links. */
export function resolveLinks(answer: string, facts: AssistantFact[]): LinkedAnswer {
  const byKey = new Map(facts.map((f) => [`${f.kind}:${f.id}`, f]));
  const links = new Map<string, AssistantLink>();
  const text = answer
    .replace(MARKER, (_m, word: 'tugas' | 'proyek', id: string) => {
      const kind = KIND_BY_WORD[word];
      const fact = byKey.get(`${kind}:${id}`);
      const href = fact ? hrefOf(fact) : null;
      if (!fact || !href) return '';
      links.set(`${kind}:${id}`, { kind, id, label: fact.label, href });
      return fact.label;
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([.,;:!?])/g, '$1');
  return { text, links: [...links.values()] };
}
