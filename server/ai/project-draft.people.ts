/**
 * Matches the people a project story names to accounts, for "Ceritakan proyeknya". The code decides,
 * never the model, and nothing about accounts is sent to the model: it only returned names. The pool
 * is the people picker's for a new project (`team/picker.query.ts`: approved, unbanned accounts), so a
 * suggestion is always someone the member form would let the user add. The caller is left out: the
 * creator is already the project's manager.
 */
import { and, asc, eq, or, type SQL, sql } from 'drizzle-orm';
import { db } from '../db';
import { profile, user } from '../db/schema';
import type { Executor } from '../pm/tx';
import { displayNameSql } from '../profile/profile.name';
import { accountActive } from '../team/account-active';
import type { DraftPeople } from './project-draft.compose';
import { PROJECT_DRAFT_MATCHES_PER_NAME } from './project-draft.limits';
import { type DraftMember, matchMember, normalizeName } from './task-draft.members';

/** Most accounts read for one story: enough for every name's whole-word hits, bounded either way. */
export const DRAFT_PEOPLE_CANDIDATES_MAX = 200;

const NO_DRAFT_PEOPLE: DraftPeople = { memberSuggestions: [], unmatchedNames: [] };

type Candidate = DraftMember & { jobTitle: string | null; image: string | null };

/** Every word of every name, once; `normalizeName` leaves letters and digits only, safe in a regex. */
function wordsOf(names: readonly string[]): string[] {
  return [...new Set(names.flatMap((n) => normalizeName(n).split(' ')).filter(Boolean))];
}

/** Active accounts (the caller included, so a name that means them is not reported missing) whose name has one of `words` as a whole word. */
async function loadCandidates(words: readonly string[], exec: Executor): Promise<Candidate[]> {
  // `\m`/`\M` are Postgres word boundaries: "bu" fits "Bu Rina", never "Budi".
  const hits: SQL[] = words.map((w) => sql`${displayNameSql} ~* ${`\\m${w}\\M`}`);
  return exec
    .select({ id: user.id, name: displayNameSql, jobTitle: profile.jobTitle, image: user.image })
    .from(user)
    .leftJoin(profile, eq(profile.userId, user.id))
    .where(and(accountActive, or(...hits)))
    .orderBy(asc(displayNameSql), asc(user.id))
    .limit(DRAFT_PEOPLE_CANDIDATES_MAX);
}

/**
 * Pure side: `names` against `candidates`. A name that fits the caller alone is dropped (they manage
 * the project already); one that fits several people proposes each (at most
 * `PROJECT_DRAFT_MATCHES_PER_NAME`); one that fits nobody is reported back as written.
 */
export function suggestMembers(
  names: readonly string[],
  candidates: readonly Candidate[],
  callerId: string,
): DraftPeople {
  const out: DraftPeople = { memberSuggestions: [], unmatchedNames: [] };
  const proposed = new Set<string>();
  const byId = new Map(candidates.map((c) => [c.id, c]));
  for (const mentionedAs of names) {
    const match = matchMember(mentionedAs, candidates);
    if (match.kind === 'none') {
      out.unmatchedNames.push(mentionedAs);
      continue;
    }
    const found = match.kind === 'one' ? [match.member] : match.members;
    for (const m of found.slice(0, PROJECT_DRAFT_MATCHES_PER_NAME)) {
      const c = byId.get(m.id);
      if (!c || c.id === callerId || proposed.has(c.id)) continue;
      proposed.add(c.id);
      out.memberSuggestions.push({ ...c, mentionedAs });
    }
  }
  return out;
}

/** The member suggestions for the names a story gave; one query whatever the number of names. */
export async function matchDraftPeople(
  callerId: string,
  names: readonly string[],
  exec: Executor = db,
): Promise<DraftPeople> {
  const words = wordsOf(names);
  if (words.length === 0) return NO_DRAFT_PEOPLE;
  return suggestMembers(names, await loadCandidates(words, exec), callerId);
}
