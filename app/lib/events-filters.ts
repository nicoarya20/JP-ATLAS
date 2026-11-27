/**
 * Events list filters in the URL (Indonesian keys and values) and their API query. The default
 * (upcoming, no kind, no project, no search, list view) leaves the URL, so a clean list has a clean
 * address. The calendar view (H-D3c) adds its scale and the day it shows; its query is built in
 * `events-calendar.ts`.
 */
import { EVENT_SEARCH_MAX, type EventTab } from '@server/event/events.dto';
import { type IsoDate, isInCalendarRange } from '@server/metrics/dates';
import { EVENT_KINDS, type EventKind } from '@server/pm/enums';
import { type FilterPatch, readEnum, readString } from './use-url-filters';

export const EVENT_FILTER_PARAMS = {
  time: 'waktu',
  kind: 'jenis',
  project: 'proyek',
  q: 'q',
  view: 'tampilan',
  scale: 'skala',
  day: 'tanggal',
} as const;

export const EVENT_VIEWS = ['daftar', 'kalender'] as const;
export type EventView = (typeof EVENT_VIEWS)[number];
export const EVENT_SCALES = ['bulan', 'minggu'] as const;
export type EventScale = (typeof EVENT_SCALES)[number];

/** URL word → API tab. */
const TIME_SLUGS = { 'akan-datang': 'upcoming', lewat: 'past' } as const satisfies Record<
  string,
  EventTab
>;
export type EventTimeSlug = keyof typeof TIME_SLUGS;
export const EVENT_TIME_SLUGS = Object.keys(TIME_SLUGS) as EventTimeSlug[];

/** Rows per keyset page; the server default is smaller, the plan (P6 §5) asks for 30. */
export const EVENT_PAGE_SIZE = 30;

export type EventFilters = {
  waktu: EventTimeSlug;
  /** One kind, or '' for every kind. */
  jenis: EventKind | '';
  /** Project id; '' = every project the viewer can see. */
  proyek: string;
  q: string;
  tampilan: EventView;
  skala: EventScale;
  /** The day the calendar shows and has selected; '' = the server's today. */
  tanggal: IsoDate | '';
};

export const DEFAULT_EVENT_FILTERS: EventFilters = {
  waktu: 'akan-datang',
  jenis: '',
  proyek: '',
  q: '',
  tampilan: 'daftar',
  skala: 'bulan',
  tanggal: '',
};

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A real `YYYY-MM-DD` inside the supported calendar years; anything else reads as "today". */
function readDay(sp: URLSearchParams, key: string): IsoDate | '' {
  const v = sp.get(key)?.trim() ?? '';
  if (!ISO_DAY.test(v)) return '';
  const d = new Date(`${v}T00:00:00Z`);
  const real = !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
  return real && isInCalendarRange(v as IsoDate) ? (v as IsoDate) : '';
}

/** URL → filters; unknown values (typos, old links) fall back to the defaults. */
export function parseEventFilters(sp: URLSearchParams): EventFilters {
  const P = EVENT_FILTER_PARAMS;
  return {
    waktu: readEnum(sp, P.time, EVENT_TIME_SLUGS, DEFAULT_EVENT_FILTERS.waktu),
    jenis: readEnum<EventKind | ''>(sp, P.kind, EVENT_KINDS, ''),
    proyek: readString(sp, P.project),
    q: readString(sp, P.q).slice(0, EVENT_SEARCH_MAX),
    tampilan: readEnum(sp, P.view, EVENT_VIEWS, DEFAULT_EVENT_FILTERS.tampilan),
    skala: readEnum(sp, P.scale, EVENT_SCALES, DEFAULT_EVENT_FILTERS.skala),
    tanggal: readDay(sp, P.day),
  };
}

/** Query for `GET /api/app/events` without the cursor, which belongs to the page being fetched. */
export type EventListQuery = {
  tab: EventTab;
  kind?: EventKind;
  projectId?: string;
  q?: string;
  /** Calendar window (both ends `YYYY-MM-DD`), replacing the tab's cut on now; list view sends none. */
  from?: string;
  to?: string;
  limit: number;
};

export function toEventQuery(f: EventFilters): EventListQuery {
  return {
    tab: TIME_SLUGS[f.waktu],
    ...(f.jenis ? { kind: f.jenis } : {}),
    ...(f.proyek ? { projectId: f.proyek } : {}),
    ...(f.q.trim() ? { q: f.q.trim() } : {}),
    limit: EVENT_PAGE_SIZE,
  };
}

/** True when a kind, a project or a search narrows the list, so an empty result offers "Hapus saringan". */
export function hasEventFilters(f: EventFilters): boolean {
  return f.jenis !== '' || f.proyek !== '' || f.q.trim() !== '';
}

/** URL change that clears kind, project and search; the chosen tab stays. */
export const clearEventFiltersPatch = (): FilterPatch => ({
  [EVENT_FILTER_PARAMS.kind]: null,
  [EVENT_FILTER_PARAMS.project]: null,
  [EVENT_FILTER_PARAMS.q]: null,
});

/** The tab slug as the URL stores it: the default leaves the address. */
export const timePatch = (slug: EventTimeSlug): FilterPatch => ({
  [EVENT_FILTER_PARAMS.time]: slug === DEFAULT_EVENT_FILTERS.waktu ? null : slug,
});

/** List or calendar; the list is the default and leaves the address. */
export const viewPatch = (view: EventView): FilterPatch => ({
  [EVENT_FILTER_PARAMS.view]: view === DEFAULT_EVENT_FILTERS.tampilan ? null : view,
});

/** Month or week; the month is the default and leaves the address. */
export const scalePatch = (scale: EventScale): FilterPatch => ({
  [EVENT_FILTER_PARAMS.scale]: scale === DEFAULT_EVENT_FILTERS.skala ? null : scale,
});

/** The calendar day; the server's today leaves the address, so "Hari ini" is a clean URL. */
export const dayPatch = (day: IsoDate, today: IsoDate): FilterPatch => ({
  [EVENT_FILTER_PARAMS.day]: day === today ? null : day,
});
