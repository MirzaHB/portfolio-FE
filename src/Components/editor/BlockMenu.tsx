import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Block } from './blocks';

export interface MenuItem extends Pick<Block, 'id' | 'label' | 'glyph' | 'shortcut'> {
  onSelect: () => void;
  danger?: boolean;
  /** Starts a new group, with this heading above it. */
  group?: string;
}

interface Props {
  label: string;
  items: MenuItem[];
  rect: DOMRect | null;
  /** The editor keeps focus while the / menu is open, so it forwards its keys here. */
  keyHandler: React.RefObject<((event: KeyboardEvent) => boolean) | null>;
  onClose?: () => void;
}

const GAP = 6;
const EDGE = 8;

/** A floating list, used for both the / menu and the menu on a block's handle. */
const BlockMenu: React.FC<Props> = ({ label, items, rect, keyHandler, onClose }) => {
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const ids = items.map(i => i.id).join();
  useEffect(() => setActive(0), [ids]);

  useLayoutEffect(() => {
    const menu = root.current;
    if (!menu || !rect) return;
    const { offsetWidth: width, offsetHeight: height } = menu;
    const below = rect.bottom + GAP;
    const fits = below + height <= window.innerHeight - EDGE;
    setPosition({
      left: Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE)),
      top: fits ? below : Math.max(EDGE, rect.top - GAP - height),
    });
  }, [rect, ids]);

  useEffect(() => {
    root.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active]);

  // Assigned during render so the very next key press sees the current items.
  keyHandler.current = event => {
    if (items.length === 0) return false;
    if (event.key === 'ArrowDown') setActive(i => (i + 1) % items.length);
    else if (event.key === 'ArrowUp') setActive(i => (i - 1 + items.length) % items.length);
    else if (event.key === 'Enter' || event.key === 'Tab') (items[active] ?? items[0]).onSelect();
    else return false;
    return true;
  };

  useEffect(() => {
    if (!onClose) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && !keyHandler.current?.(e)) return;
      if (e.key === 'Escape') onClose();
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('scroll', onClose, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('scroll', onClose);
    };
  }, [onClose, keyHandler]);

  if (!rect) return null;

  return createPortal(
    <div
      ref={root}
      className="block-menu"
      role="listbox"
      aria-label={label}
      data-no-push
      style={position ?? { visibility: 'hidden', left: 0, top: 0 }}
      onMouseDown={e => e.preventDefault()}
    >
      {items.length === 0 && <p className="block-menu-empty">No matching blocks</p>}
      {items.map((item, i) => (
        <React.Fragment key={item.id}>
          {item.group && <p className="block-menu-group">{item.group}</p>}
          <button
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={i === active}
            className={`block-menu-item${item.danger ? ' is-danger' : ''}`}
            onMouseMove={() => setActive(i)}
            onClick={item.onSelect}
          >
            <span className="block-menu-glyph" aria-hidden="true">{item.glyph}</span>
            <span className="block-menu-label">{item.label}</span>
            {item.shortcut && <kbd>{item.shortcut}</kbd>}
          </button>
        </React.Fragment>
      ))}
    </div>,
    document.body
  );
};

export default BlockMenu;
