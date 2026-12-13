import { useEffect, useState, type RefObject } from 'react';
import { isAtPageBottom, SCROLL_PADDING_TOLERANCE_PX } from './is-at-page-bottom';
import { INITIAL_ACTIVE_SECTION_ID, navigation } from './navigation';

export function useActiveSection(headerRef: RefObject<HTMLElement | null>): string {
  const [activeSectionId, setActiveSectionId] = useState(INITIAL_ACTIVE_SECTION_ID);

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
      setActiveSectionId(currentSectionId);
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
  }, [headerRef]);

  return activeSectionId;
}
