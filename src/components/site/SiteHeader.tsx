'use client';

import { useEffect, useRef, useState } from 'react';
import { Brand } from './Brand';
import { Icon } from './Icon';
import { isAtPageBottom, SCROLL_PADDING_TOLERANCE_PX } from './is-at-page-bottom';

const INITIAL_ACTIVE_SECTION_ID = 'beranda';
const DESKTOP_NAV_MIN_WIDTH_PX = 1200;

const navigation = [
  ['beranda', 'Beranda'],
  ['tentang', 'Tentang'],
  ['divisi', 'Divisi'],
  ['pengurus', 'Pengurus'],
  ['publikasi', 'Publikasi & Riset'],
  ['kegiatan', 'Kegiatan'],
  ['rekrutmen', 'Rekrutmen'],
  ['kontak', 'Kontak'],
];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [activeSection, setActiveSection] = useState(INITIAL_ACTIVE_SECTION_ID);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const previousOffset = root.style.getPropertyValue('--header-offset');
    const sections = navigation.flatMap(([id]) => {
      const section = document.getElementById(id);
      return section ? [section] : [];
    });
    let frame: number | null = null;
    let disposed = false;

    const updateActiveSection = () => {
      frame = null;
      const headerHeight = headerRef.current?.getBoundingClientRect().height;
      if (headerHeight && root.style.getPropertyValue('--header-offset') !== `${headerHeight}px`) {
        root.style.setProperty('--header-offset', `${headerHeight}px`);
      }
      // Anchor scrolling can round fractional section positions by a CSS pixel.
      const activationLine =
        parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) + SCROLL_PADDING_TOLERANCE_PX;
      let current = INITIAL_ACTIVE_SECTION_ID;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= activationLine) current = section.id;
      }
      // The last section may not reach the header when the viewport is tall.
      if (
        window.scrollY > 0 &&
        isAtPageBottom(window.scrollY, window.innerHeight, document.documentElement.scrollHeight)
      ) {
        current = sections.at(-1)?.id ?? current;
      }
      setActiveSection(current);
    };
    const scheduleUpdate = () => {
      if (!disposed && frame === null) frame = requestAnimationFrame(updateActiveSection);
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
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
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
    const resize = () => { if (media.matches) setOpen(false); };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setOpen(false);
    };
    media.addEventListener('change', resize);
    document.addEventListener('keydown', keydown);
    document.addEventListener('pointerdown', outside);
    return () => {
      media.removeEventListener('change', resize);
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('pointerdown', outside);
    };
  }, [open]);

  function navigate(id: string) {
    setOpen(false);
    document.getElementById(id)?.focus({ preventScroll: true });
  }

  return (
    <header
      className="site-header"
      ref={headerRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="container header-inner">
        <Brand />
        <button ref={buttonRef} type="button" className="menu-toggle" aria-label={open ? 'Tutup menu navigasi' : 'Buka menu navigasi'} aria-expanded={open} aria-controls="main-navigation" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'close' : 'menu'} />
        </button>
        <div id="main-navigation" className={`navigation-panel${open ? ' is-open' : ''}`}>
          <nav aria-label="Navigasi utama">
            {navigation.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={activeSection === id ? 'location' : undefined} onClick={() => navigate(id)}>{label}</a>)}
          </nav>
          <div className="header-actions">
            <a className="button button-primary header-cta" href="#rekrutmen" onClick={() => navigate('rekrutmen')}>Open Recruitment</a>
          </div>
        </div>
      </div>
    </header>
  );
}
