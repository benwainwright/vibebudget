import { NavLink } from 'react-router';
import styles from './SettingsLayout.module.css';
import type { useSettingsLayout } from './useSettingsLayout.ts';

type SettingsNavProperties = Readonly<Pick<ReturnType<typeof useSettingsLayout>, 'groups'>>;

export function SettingsNav({ groups }: SettingsNavProperties) {
  return (
    <nav aria-label="Settings" className={styles['nav']}>
      {groups.map(({ name, sections }) => (
        <div key={name} role="group" aria-label={name}>
          <div aria-hidden className={styles['group']}>
            {name}
          </div>
          {sections.map((section) => (
            <NavLink key={section.to} to={section.to}>
              {section.label}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
