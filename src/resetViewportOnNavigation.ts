import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

type ViewportDocument = Pick<Document, 'activeElement'>;
type ViewportWindow = Pick<Window, 'scrollTo'>;

export function resetViewport(win: ViewportWindow, doc: ViewportDocument) {
  const active = doc.activeElement as { blur?: () => void } | null;
  active?.blur?.();
  win.scrollTo(0, 0);
}

// The Android keyboard scrolls the page to keep a focused input visible; without this,
// the next screen opens at that offset with the header and navigation scrolled out of view.
export function useResetViewportOnNavigation() {
  const { pathname } = useLocation();
  useEffect(() => {
    resetViewport(window, document);
  }, [pathname]);
}

export function ResetViewportOnNavigation() {
  useResetViewportOnNavigation();
  return null;
}
