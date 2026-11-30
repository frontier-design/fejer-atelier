import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
}

/** a small menu where the page was right-clicked; any click elsewhere, or Escape, closes it */
export function ContextMenu({ at, items, onClose }: { at: { x: number; y: number }; items: MenuItem[]; onClose: () => void }) {
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.context-menu')) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  // kept inside the window
  const x = Math.min(at.x, window.innerWidth - 168);
  const y = Math.min(at.y, window.innerHeight - 12 - items.length * 28);
  return createPortal(
    <div className="context-menu" role="menu" style={{ transform: `translate(${x}px, ${y}px)` }} onContextMenu={(e) => e.preventDefault()}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            item.onSelect();
            onClose();
          }}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}
