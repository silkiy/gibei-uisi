import { useEffect, useState, type RefObject } from 'react';
import { resolveActiveSectionId } from './active-section';
import { isAtPageBottom, SCROLL_PADDING_TOLERANCE_PX } from './is-at-page-bottom';
import { INITIAL_ACTIVE_SECTION_ID, navigation } from './navigation';

/** Anchor scrolling can round fractional section positions by a CSS pixel. */
function readActivationLine(scrollPaddingTop: string): number {
  return parseFloat(scrollPaddingTop) + SCROLL_PADDING_TOLERANCE_PX;
}

/** Mirror the header height into `--header-offset` only when it changed. */
function syncHeaderOffset(header: HTMLElement | null, root: HTMLElement): void {
  const headerHeight = header?.getBoundingClientRect().height;
  if (headerHeight && root.style.getPropertyValue('--header-offset') !== `${headerHeight}px`) {
    root.style.setProperty('--header-offset', `${headerHeight}px`);
  }
}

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
      syncHeaderOffset(headerRef.current, root);
      const positions = sections.map((section) => ({
        id: section.id,
        top: section.getBoundingClientRect().top,
      }));
      setActiveSectionId(
        resolveActiveSectionId(
          positions,
          readActivationLine(getComputedStyle(root).scrollPaddingTop),
          INITIAL_ACTIVE_SECTION_ID,
          window.scrollY > 0 &&
            isAtPageBottom(window.scrollY, window.innerHeight, root.scrollHeight),
        ),
      );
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
