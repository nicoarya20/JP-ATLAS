/**
 * Assembles the event routes under `/api/app/events` (S7 E-06): reads (`app-events.read.ts`),
 * writes (`app-events.write.ts`), minutes (`app-events.notes.ts`), meeting photos
 * (`app-events.photos.ts`), meeting recordings (`app-events.recordings.ts`, live `app-events.recordings.live.ts`) and outcomes (`app-events.outcomes*.ts`). It defines no route of its own,
 * so every mounted router keeps its own route budget.
 *
 * `appContext` is the 401 gate: it answers before body validation, so an anonymous caller never
 * sees a 422 schema hint. It is nested (not thrown from a `derive` of our own) because a thrown
 * `status()` in `derive` becomes a 500. `DELETE /:id` (the Trash) is in `app-events.trash.ts`.
 */
import { Elysia } from 'elysia';
import { appContext } from './app-context';
import { eventNotesApi } from './app-events.notes';
import { eventOutcomesApi } from './app-events.outcomes';
import { eventOutcomesExtractApi } from './app-events.outcomes.extract';
import { eventPhotosApi } from './app-events.photos';
import { eventReadApi } from './app-events.read';
import { eventRecordingsApi } from './app-events.recordings';
import { eventRecordingsLiveApi } from './app-events.recordings.live';
import { eventWriteApi } from './app-events.write';

export const eventsApi = new Elysia({ prefix: '/events' })
  .use(appContext)
  .use(eventWriteApi)
  .use(eventNotesApi)
  .use(eventPhotosApi)
  .use(eventRecordingsApi)
  .use(eventRecordingsLiveApi)
  .use(eventOutcomesApi)
  .use(eventOutcomesExtractApi)
  .use(eventReadApi);
