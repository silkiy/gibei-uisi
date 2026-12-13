import { useEffect, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { DESKTOP_NAV_MIN_WIDTH_PX } from './navigation';

export function useMenuDismissal(
  isNavigationOpen: boolean,
  setNavigationOpen: Dispatch<SetStateAction<boolean>>,
  buttonRef: RefObject<HTMLButtonElement | null>,
  headerRef: RefObject<HTMLElement | null>,
): void {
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
  }, [isNavigationOpen, setNavigationOpen, buttonRef, headerRef]);
}
