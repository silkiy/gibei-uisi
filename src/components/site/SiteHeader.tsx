'use client';

import { useRef, useState } from 'react';
import { Brand } from './Brand';
import { MainNavigation, MenuToggle } from './HeaderNavigation';
import { navigation } from './navigation';
import { useActiveSection } from './use-active-section';
import { useMenuDismissal } from './use-menu-dismissal';

export function SiteHeader() {
  const [isNavigationOpen, setNavigationOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const activeSectionId = useActiveSection(headerRef);

  useMenuDismissal(isNavigationOpen, setNavigationOpen, buttonRef, headerRef);

  function navigateToSection(id: string) {
    setNavigationOpen(false);
    document.getElementById(id)?.focus({ preventScroll: true });
  }

  return (
    <header
      className="site-header"
      ref={headerRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setNavigationOpen(false);
      }}
    >
      <div className="container header-inner">
        <Brand />
        <MenuToggle
          isOpen={isNavigationOpen}
          buttonRef={buttonRef}
          onToggle={() => setNavigationOpen(!isNavigationOpen)}
        />
        <MainNavigation
          navigation={navigation}
          activeSectionId={activeSectionId}
          isOpen={isNavigationOpen}
          onNavigate={navigateToSection}
        />
      </div>
    </header>
  );
}
