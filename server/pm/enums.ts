/**
 * Shared enum tuples for the PM modules (S0-S2, S3 Inbox, S7 Events). Single source for DB CHECK
 * constraints, API validation and UI selects; keep this file dependency-free
 * so the browser bundle can import it.
 */

export const PROJECT_STATUSES = ['draft', 'active', 'on_hold', 'completed', 'canceled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
export type ProjectPriority = (typeof PROJECT_PRIORITIES)[number];

export const PROJECT_MEMBER_ROLES = ['manager', 'member', 'viewer'] as const;
export type ProjectMemberRole = (typeof PROJECT_MEMBER_ROLES)[number];

export const PROJECT_CONDITIONS = ['on_track', 'at_risk', 'off_track'] as const;
export type ProjectCondition = (typeof PROJECT_CONDITIONS)[number];

// Stored in project_phase.status; `in_progress` (not `active`) follows R02 so the DB and the DTO share one word.
export const PHASE_STATUSES = ['not_started', 'in_progress', 'done'] as const;
export type PhaseStatus = (typeof PHASE_STATUSES)[number];

// Why a deadline was moved (S5). Four buckets keep the select short for non-technical users;
// the free-text `reason` carries the detail. Replaces the five-value draft in R02 (see the S5a-01 report).
export const EXTENSION_REASON_CATEGORIES = [
  'scope_change',
  'dependency',
  'resource',
  'other',
] as const;
export type ExtensionReasonCategory = (typeof EXTENSION_REASON_CATEGORIES)[number];

export const TASK_BASE_KINDS = ['task', 'issue', 'idea'] as const;
export type TaskBaseKind = (typeof TASK_BASE_KINDS)[number];

// What a saved project_template was built from: an existing project (the only path the UI offers now),
// or, on older rows, a story-mode draft or a hand-typed form.
export const PROJECT_TEMPLATE_SOURCES = ['story', 'manual', 'project'] as const;
export type ProjectTemplateSource = (typeof PROJECT_TEMPLATE_SOURCES)[number];

export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done', 'canceled'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_CANCEL_CATEGORIES = [
  'duplicate',
  'not_needed',
  'out_of_scope',
  'created_by_mistake',
  'other',
] as const;
export type TaskCancelCategory = (typeof TASK_CANCEL_CATEGORIES)[number];

// Values are stored verbatim in profile.text_size and mirror the three UI scales (1 / 1.25 / 1.5).
export const TEXT_SIZES = ['normal', 'besar', 'sangat_besar'] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export const APPROVAL_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

// --- Event (S7) ---

// `meeting` is the default: almost every event created from the two-stage form is a meeting.
export const EVENT_KINDS = ['meeting', 'review', 'important', 'team', 'other'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

// Where it happens decides which field the form asks for next: a room (`location_text`) or a link (`meeting_url`).
export const EVENT_LOCATION_TYPES = ['offline', 'online'] as const;
export type EventLocationType = (typeof EVENT_LOCATION_TYPES)[number];

// Notes stay editable while `draft`; `waiting_confirm` = extracted meeting outcomes await a human
// (set by the server only); `confirmed` is what participants are told to read.
export const EVENT_NOTE_STATUSES = ['draft', 'waiting_confirm', 'confirmed'] as const;
export type EventNoteStatus = (typeof EVENT_NOTE_STATUSES)[number];

// What a client may send when saving the minutes: `waiting_confirm` is only ever set by extraction.
export const EVENT_NOTE_WRITABLE_STATUSES = ['draft', 'confirmed'] as const;
export type EventNoteWritableStatus = (typeof EVENT_NOTE_WRITABLE_STATUSES)[number];

// One meeting outcome sorted out of the minutes (05-events #8): only `task` may become a task row.
export const EVENT_OUTCOME_KINDS = ['task', 'decision', 'info', 'question'] as const;
export type EventOutcomeKind = (typeof EVENT_OUTCOME_KINDS)[number];

// Every outcome starts as a `draft` proposal; nothing becomes a task until a human confirms it.
export const EVENT_OUTCOME_STATUSES = ['draft', 'confirmed', 'discarded'] as const;
export type EventOutcomeStatus = (typeof EVENT_OUTCOME_STATUSES)[number];

// Raw material the minutes were read from; voice comes later, so only `photo` exists for now.
export const EVENT_NOTE_SOURCE_KINDS = ['photo', 'audio'] as const;
export type EventNoteSourceKind = (typeof EVENT_NOTE_SOURCE_KINDS)[number];

// Reading a photo into text runs after the upload, so a source waits, succeeds or fails.
// `recording` (migration 0043): a live meeting recording still receiving audio from the browser.
export const EVENT_NOTE_SOURCE_STATUSES = ['pending', 'done', 'failed', 'recording'] as const;
export type EventNoteSourceStatus = (typeof EVENT_NOTE_SOURCE_STATUSES)[number];

// Where a recording came from (migration 0043): a file the user uploaded, or "Rekam rapat" in the browser.
export const EVENT_NOTE_SOURCE_ORIGINS = ['upload', 'live'] as const;
export type EventNoteSourceOrigin = (typeof EVENT_NOTE_SOURCE_ORIGINS)[number];

// Speaker separation runs after the plain text; null on the row means it was not attempted.
export const EVENT_NOTE_SPEAKERS_STATUSES = ['pending', 'done', 'failed'] as const;
export type EventNoteSpeakersStatus = (typeof EVENT_NOTE_SPEAKERS_STATUSES)[number];

// A live recording sends two streams: short `piece`s turned into text, and `part`s joined into one file.
export const EVENT_NOTE_LIVE_CHUNK_KINDS = ['piece', 'part'] as const;
export type EventNoteLiveChunkKind = (typeof EVENT_NOTE_LIVE_CHUNK_KINDS)[number];

// A piece waits for its text, gets it or fails; a part is `done` once stored.
export const EVENT_NOTE_LIVE_CHUNK_STATUSES = ['pending', 'done', 'failed'] as const;
export type EventNoteLiveChunkStatus = (typeof EVENT_NOTE_LIVE_CHUNK_STATUSES)[number];

// Default reminder offsets in minutes before `starts_at`: one day ahead to plan, 30 minutes ahead to join.
// Not an enum: this is the DEFAULT of `event.reminders_minutes`, and the per-event list may differ.
export const EVENT_REMINDER_OFFSETS_MIN = [1440, 30] as const;
export type EventReminderOffset = (typeof EVENT_REMINDER_OFFSETS_MIN)[number];

// --- Inbox / notification (S3) ---

/** `action` = "Perlu Anda tanggapi" (resolves itself), `info` = "Kabar terbaru" (bundled, read-only). */
export const NOTIFICATION_LANES = ['action', 'info'] as const;
export type NotificationLane = (typeof NOTIFICATION_LANES)[number];

/** What `ref_id` points at; the card's button is built from the pair (`leave` joined with migration 0021). */
export const NOTIFICATION_REF_TYPES = [
  'task',
  'project',
  'user',
  'event',
  'comment',
  'leave',
] as const;
export type NotificationRefType = (typeof NOTIFICATION_REF_TYPES)[number];

/** Why a card stopped needing a response; written by the service that changed the target. */
export const RESOLVE_REASONS = [
  'acted',
  'elsewhere',
  'target_closed',
  'superseded',
  'expired',
] as const;
export type ResolveReason = (typeof RESOLVE_REASONS)[number];

/** Preference categories; a missing row means "on", so `notification_pref` stays empty until a user opts out. */
export const NOTIFICATION_PREF_CATEGORIES = ['event_reminder', 'news'] as const;
export type NotificationPrefCategory = (typeof NOTIFICATION_PREF_CATEGORIES)[number];
