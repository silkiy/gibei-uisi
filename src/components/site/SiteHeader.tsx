'use client';

import { useEffect, useRef, useState } from 'react';
import { Brand } from './Brand';
import { MainNavigation, MenuToggle } from './HeaderNavigation';
import { isAtPageBottom, SCROLL_PADDING_TOLERANCE_PX } from './is-at-page-bottom';
import { DESKTOP_NAV_MIN_WIDTH_PX, INITIAL_ACTIVE_SECTION_ID, navigation } from './navigation';

export function SiteHeader() {
  const [isNavigationOpen, setNavigationOpen] = useState(false);
  const [activeSection, setActiveSection] = useState(INITIAL_ACTIVE_SECTION_ID);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const previousOffset = root.style.getPropertyValue('--header-offset');
    const sections = navigation.flatMap(({ id }) => {
      const section = document.getElementById(id);
      return section ? [section] : [];
    });
    let animationFrameId: number | null = null;
    let isDisposed = false;

    const updateActiveSection = () => {
      animationFrameId = null;
      const headerHeight = headerRef.current?.getBoundingClientRect().height;
      if (headerHeight && root.style.getPropertyValue('--header-offset') !== `${headerHeight}px`) {
        root.style.setProperty('--header-offset', `${headerHeight}px`);
      }
      // Anchor scrolling can round fractional section positions by a CSS pixel.
      const activationLine =
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + SCROLL_PADDING_TOLERANCE_PX;
      let currentSectionId = INITIAL_ACTIVE_SECTION_ID;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= activationLine) currentSectionId = section.id;
      }
      // The last section may not reach the header when the viewport is tall.
      if (
        window.scrollY > 0 &&
        isAtPageBottom(window.scrollY, window.innerHeight, document.documentElement.scrollHeight)
      ) {
        currentSectionId = sections.at(-1)?.id ?? currentSectionId;
      }
      setActiveSection(currentSectionId);
    };
    const scheduleUpdate = () => {
      if (!isDisposed && animationFrameId === null) {
        animationFrameId = requestAnimationFrame(updateActiveSection);
      }
    };
    const observer = new ResizeObserver(scheduleUpdate);
    observer.observe(document.body);
    if (headerRef.current) observer.observe(headerRef.current);
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('hashchange', scheduleUpdate);
    document.fonts.ready.then(scheduleUpdate);
    scheduleUpdate();
    return () => {
      isDisposed = true;
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      observer.disconnect();
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('hashchange', scheduleUpdate);
      if (previousOffset) root.style.setProperty('--header-offset', previousOffset);
      else root.style.removeProperty('--header-offset');
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia(`(min-width: ${DESKTOP_NAV_MIN_WIDTH_PX}px)`);
    const resize = () => { if (media.matches) setNavigationOpen(false); };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isNavigationOpen) {
        setNavigationOpen(false);
        buttonRef.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) {
        setNavigationOpen(false);
      }
    };
    media.addEventListener('change', resize);
    document.addEventListener('keydown', keydown);
    document.addEventListener('pointerdown', outside);
    return () => {
      media.removeEventListener('change', resize);
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('pointerdown', outside);
    };
  }, [isNavigationOpen]);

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
          activeSectionId={activeSection}
          isOpen={isNavigationOpen}
          onNavigate={navigateToSection}
        />
      </div>
    </header>
  );
}
