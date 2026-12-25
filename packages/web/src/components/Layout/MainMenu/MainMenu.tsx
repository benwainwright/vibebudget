import { Menu } from 'antd';
import { Link } from 'react-router';
import { PAGES } from '../menu-pages.tsx';
import type { useLayout } from '../useLayout.ts';

type MainMenuProperties = Readonly<Pick<ReturnType<typeof useLayout>, 'page' | 'close' | 'warm'>>;

export function MainMenu({ page, close, warm }: MainMenuProperties) {
  return (
    <nav aria-label="Main">
      <Menu
        mode="inline"
        theme="dark"
        style={{ borderInlineEnd: 'none', background: 'transparent' }}
        selectedKeys={page ? [page.to] : []}
        items={PAGES.map((item) => ({
          key: item.to,
          icon: item.icon,
          label: (
            <Link to={item.to} onClick={close} onMouseEnter={warm(item.to)} onFocus={warm(item.to)}>
              {item.label}
            </Link>
          ),
        }))}
      />
    </nav>
  );
}
