/** The confirm dialogs (T2) of the live recording dialog: stop, discard, finish with gaps, skip, finish orphan. */
import { confirmAction } from '~/components/ui/confirmAction';
import type { NAMESPACES } from '~/i18n';
import type { LiveController } from './live-session.controller';

type Copy = (typeof NAMESPACES.eventRecordingLive)['id'];

/** Opens each confirm; the action runs on the controller only after the reader agrees. */
export function liveConfirms(C: Copy, ctl: LiveController) {
  return {
    stop: () =>
      confirmAction({
        title: C.stopConfirm.title,
        body: C.stopConfirm.body,
        confirmLabel: C.stopConfirm.confirm,
        onConfirm: ctl.stop,
      }),
    discard: (sourceId?: string) =>
      confirmAction({
        title: C.cancelConfirm.title,
        body: C.cancelConfirm.body,
        confirmLabel: C.cancelConfirm.confirm,
        danger: true,
        onConfirm: () => void ctl.discard(sourceId),
      }),
    acceptGaps: () =>
      confirmAction({
        title: C.gaps.confirmTitle,
        body: C.gaps.confirmBody,
        confirmLabel: C.gaps.confirm,
        danger: true,
        onConfirm: () => ctl.sendRest(true),
      }),
    skipRefused: () =>
      confirmAction({
        title: C.skipRefused.title,
        body: C.skipRefused.body,
        confirmLabel: C.skipRefused.confirm,
        danger: true,
        onConfirm: () => void ctl.skipRefused(),
      }),
    finishOrphan: () =>
      confirmAction({
        title: C.orphanFinish.title,
        body: C.orphanFinish.body,
        confirmLabel: C.orphanFinish.confirm,
        onConfirm: () => void ctl.finishOrphan(),
      }),
  };
}
