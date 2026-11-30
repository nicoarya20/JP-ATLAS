/**
 * Numbered paging of the task list (Tampilan Tugas). Pure: the request schema and the browser's URL
 * parser (`?hal=`) clamp to the same number.
 */

/**
 * Highest numbered page `GET /tasks?page=` accepts; with the largest `limit` that is an OFFSET of
 * about a million rows, far past any team's list, so a forged page cannot ask for more.
 */
export const TASK_PAGE_NUMBER_MAX = 10_000;
