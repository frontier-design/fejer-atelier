import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react';

interface EditableTextProps {
  value: string;
  onChange: (value: string) => void;
  /** the element's own ref, for measuring it */
  textRef: Ref<HTMLParagraphElement>;
  className?: string;
  style?: CSSProperties;
  /** shown, faint, while it's empty */
  placeholder?: string;
  /** start editing as soon as it appears: a block just added */
  editNow?: boolean;
}

/**
 * Type on the canvas that edits in place: double-click it, type (Return for a new line), then click
 * away, press Escape or ⌘Return to keep it. To go back on a change, undo it (⌘Z) once out.
 */
export function EditableText({ value, onChange, textRef, className = '', style, placeholder, editNow = false }: EditableTextProps) {
  const [editing, setEditing] = useState(false);
  const el = useRef<HTMLParagraphElement | null>(null);
  const setRefs = (node: HTMLParagraphElement | null) => {
    el.current = node;
    if (typeof textRef === 'function') textRef(node);
    else if (textRef) (textRef as { current: HTMLParagraphElement | null }).current = node;
  };

  const start = () => setEditing(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- on appearing only
  useEffect(() => void (editNow && start()), []);

  // once editable: take the focus with all of it selected, so typing replaces it
  useLayoutEffect(() => {
    const node = el.current;
    if (!editing || !node) return;
    node.focus();
    const range = document.createRange();
    range.selectNodeContents(node);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, [editing]);

  const finish = (keep: boolean) => {
    const node = el.current;
    if (!node) return;
    let typed = value;
    if (keep) {
      // innerText keeps the line breaks but reports the type as styled (in capitals), so read it
      // with the styling's case turned off
      node.style.textTransform = 'none';
      typed = node.innerText.replace(/ /g, ' ').replace(/\n+$/, '');
      node.style.textTransform = '';
      onChange(typed);
    }
    // put back what React rendered, whatever the editing did to the DOM
    node.textContent = typed;
    setEditing(false);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <p
      ref={setRefs}
      className={`${className} editable${editing ? ' is-editing' : ''}${value === '' ? ' is-empty' : ''}`}
      style={style}
      data-placeholder={placeholder}
      contentEditable={editing ? 'plaintext-only' : false}
      suppressContentEditableWarning
      spellCheck={false}
      onDoubleClick={start}
      onBlur={() => editing && finish(true)}
      onKeyDown={(e) => {
        if (!editing) return;
        // Escape steps out of the text, keeping what was typed, as clicking away does
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          el.current?.blur();
        }
      }}
    >
      {value}
    </p>
  );
}
