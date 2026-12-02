/** "List | Grid | Gantt" switch of the project list; the value lives in the URL (`?tampilan=`). */
import { Group, SegmentedControl } from '@mantine/core';
import type { IconType } from 'react-icons';
import { FiBarChart2, FiGrid, FiList } from 'react-icons/fi';
import { useT } from '~/i18n';
import { VIEW_SLUGS, type ViewSlug } from '~/lib/projects-filters';

const ICONS: Record<ViewSlug, IconType> = { list: FiList, grid: FiGrid, gantt: FiBarChart2 };

type Props = { value: ViewSlug; onChange: (view: ViewSlug) => void };

/** Every option has a visible word plus a longer Indonesian hint as tooltip (`title`), never an icon alone. */
export function ViewToggle({ value, onChange }: Props) {
  const { view: VIEW_COPY } = useT('projects');
  return (
    <SegmentedControl
      value={value}
      onChange={(v) => onChange(v as ViewSlug)}
      aria-label={VIEW_COPY.label}
      data={VIEW_SLUGS.map((slug) => {
        const Icon = ICONS[slug];
        return {
          value: slug,
          label: (
            <Group
              component="span"
              gap="xs"
              /* nowrap is safe: one icon plus one short word per option */
              wrap="nowrap"
              justify="center"
              title={VIEW_COPY[slug].hint}
            >
              <Icon size="1.25em" aria-hidden />
              {VIEW_COPY[slug].label}
            </Group>
          ),
        };
      })}
    />
  );
}
