import type { RefObject } from 'react';
import { Icon } from './Icon';
import type { NavigationItem } from './navigation';

interface MainNavigationProps {
  navigation: readonly NavigationItem[];
  activeSectionId: string;
  isOpen: boolean;
  onNavigate: (id: string) => void;
}

export function MainNavigation({
  navigation,
  activeSectionId,
  isOpen,
  onNavigate,
}: MainNavigationProps) {
  return (
    <div id="main-navigation" className={`navigation-panel${isOpen ? ' is-open' : ''}`}>
      <nav aria-label="Navigasi utama">
        {navigation.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            aria-current={activeSectionId === id ? 'location' : undefined}
            onClick={() => onNavigate(id)}
          >
            {label}
          </a>
        ))}
      </nav>
      <div className="header-actions">
        <a
          className="button button-primary header-cta"
          href="#rekrutmen"
          onClick={() => onNavigate('rekrutmen')}
        >
          Open Recruitment
        </a>
      </div>
    </div>
  );
}

interface MenuToggleProps {
  isOpen: boolean;
  buttonRef: RefObject<HTMLButtonElement | null>;
  onToggle: () => void;
}

export function MenuToggle({ isOpen, buttonRef, onToggle }: MenuToggleProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="menu-toggle"
      aria-label={isOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
      aria-expanded={isOpen}
      aria-controls="main-navigation"
      onClick={onToggle}
    >
      <Icon name={isOpen ? 'close' : 'menu'} />
    </button>
  );
}
