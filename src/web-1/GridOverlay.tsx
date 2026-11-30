import { useEffect } from 'react';
import { usePersistentState } from '../hooks/usePersistentState';
import './grid.css';

const COLUMNS = 12; // matches --grid-columns

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** the layout grid's columns drawn over the page; Shift+G shows and hides it */
export function GridOverlay() {
  const [shown, setShown] = usePersistentState('fejer-brand.web-1.grid', false, (v): v is boolean => typeof v === 'boolean');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyG' || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return;
      e.preventDefault();
      setShown((s) => !s);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setShown]);

  if (!shown) return null;
  return (
    <div className="grid-overlay web-grid" aria-hidden="true">
      {Array.from({ length: COLUMNS }, (_, i) => (
        <div key={i} />
      ))}
    </div>
  );
}
