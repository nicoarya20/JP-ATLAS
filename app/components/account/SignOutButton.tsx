import { Button } from '@mantine/core';
import { useState } from 'react';
import { FiLogOut } from 'react-icons/fi';
import { useNavigate } from 'react-router';
import { confirmAction } from '~/components/ui/confirmAction';
import { notify } from '~/components/ui/notify';
import { getActiveLocale, NAMESPACES, useT } from '~/i18n';
import { signOut } from '~/lib/auth-client';

/** "Keluar dari akun" with the shared T2 confirm dialog; spins until the session is gone. */
export function SignOutButton() {
  const SIGN_OUT_COPY = useT('account').signOut;
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);

  const leave = async () => {
    setLeaving(true);
    try {
      const { error } = await signOut();
      if (error)
        throw new Error(
          error.message ?? NAMESPACES.security[getActiveLocale()].sessions.serverRefusedRetry,
        );
      navigate('/login');
    } catch (err) {
      // The session is still valid, so the user stays here and can try again.
      setLeaving(false);
      notify.fail(SIGN_OUT_COPY.failed, err);
    }
  };

  return (
    <Button
      variant="default"
      fw={700}
      leftSection={<FiLogOut size="1.25em" />}
      loading={leaving}
      onClick={() =>
        confirmAction({
          title: SIGN_OUT_COPY.title,
          body: SIGN_OUT_COPY.body,
          confirmLabel: SIGN_OUT_COPY.confirm,
          danger: true,
          onConfirm: leave,
        })
      }
    >
      {SIGN_OUT_COPY.button}
    </Button>
  );
}
