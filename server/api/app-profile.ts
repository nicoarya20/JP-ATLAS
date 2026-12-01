/** Own-profile routes (`/api/app/profile`): read, edit contact details, the status note, the text size and the language; notification switches and the delete-account check live in `app-profile.*.ts`. */
import { Elysia, t } from 'elysia';
import { LOCALES, localeCookie } from '../locale';
import { TEXT_SIZES } from '../pm/enums';
import { fail } from '../pm/respond';
import {
  isPhoneFormat,
  PHONE_FORMAT_ERROR,
  PROFILE_DEPARTMENT_MAX,
  PROFILE_NAME_MAX,
  PROFILE_NICKNAME_MAX,
  PROFILE_NOTE_MAX,
  PROFILE_PHONE_MAX,
  PROFILE_TITLE_MAX,
} from '../profile/profile.rules';
import { getProfile, updateProfile } from '../profile/profile.service';
import { textSizeCookie } from '../text-size';
import { appContext } from './app-context';
import { deleteCheckApi } from './app-profile.delete-check';
import { notificationPrefsApi } from './app-profile.notifications';

const text = (maxLength: number) => t.Optional(t.Nullable(t.String({ maxLength })));

// Unknown keys (`role`, `approvalStatus`, ...) are not rejected: the service only reads these columns.
const ProfileBody = t.Object({
  displayName: text(PROFILE_NAME_MAX),
  nickname: text(PROFILE_NICKNAME_MAX),
  phone: text(PROFILE_PHONE_MAX),
  jobTitle: text(PROFILE_TITLE_MAX),
  department: text(PROFILE_DEPARTMENT_MAX),
  note: text(PROFILE_NOTE_MAX),
  // Not t.UnionEnum: it defaults to the first value, which would reset the size on every PATCH.
  textSize: t.Optional(t.Union(TEXT_SIZES.map((size) => t.Literal(size)))),
  // Optional so older clients (mobile) keep working; same reason as textSize for not using UnionEnum.
  locale: t.Optional(t.Union(LOCALES.map((l) => t.Literal(l)))),
});

export const profileApi = new Elysia({ prefix: '/profile' })
  .use(appContext)
  .use(notificationPrefsApi)
  .use(deleteCheckApi)
  .get('/', async ({ actor, status }) => {
    const view = await getProfile(actor.user.id);
    return view ?? fail(status, 'NOT_FOUND');
  })
  .patch(
    '/',
    async ({ actor, body, set, status }) => {
      if (body.phone && !isPhoneFormat(body.phone)) {
        return fail(status, 'VALIDATION', { error: PHONE_FORMAT_ERROR });
      }
      const view = await updateProfile(actor.user.id, body);
      if (!view) return fail(status, 'NOT_FOUND');
      // The cookie lets the next page load scale text without a DB lookup (X1 D2).
      // Both preferences can arrive in one PATCH, so the cookies go out as a list.
      const cookies = [
        body.textSize ? textSizeCookie(body.textSize) : null,
        body.locale ? localeCookie(body.locale) : null,
      ].filter((c): c is string => c !== null);
      if (cookies.length > 0) set.headers['set-cookie'] = cookies;
      return view;
    },
    { body: ProfileBody },
  );
