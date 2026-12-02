import { Badge, Tooltip } from '@mantine/core';
import { useLocale, useT } from '~/i18n';
import { methodMeta } from '~/lib/login-logs-api';

/** Login-method badge; generic time/client/device/user cells live in ../logs/LogCells. */
export function MethodBadge({
  method,
  size = 'sm',
}: {
  method: string | null;
  size?: 'xs' | 'sm';
}) {
  const t = useT('security').history;
  const m = methodMeta(method, useLocale());
  const label = method === 'impersonation' ? t.impersonationNote : t.method(m.label);
  return (
    <Tooltip label={label} withArrow>
      <Badge
        color={m.color}
        variant={method === 'impersonation' ? 'filled' : 'light'}
        size={size}
        flex="0 0 auto"
      >
        {m.label}
      </Badge>
    </Tooltip>
  );
}
