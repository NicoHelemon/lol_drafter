import { useEffect, useRef, useState } from 'react';
import { search } from './search';
import { Icon } from './Icon';
import { categories } from './model';
export function Search({ navigate }: { navigate: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [query, set] = useState(''),
    [active, highlight] = useState(0);
  const hits = search(query);
  const open = !!query.trim();
  function clear() {
    set('');
    highlight(0);
  }
  function go(id: string) {
    clear();
    navigate(id);
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.key !== '/' ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.defaultPrevented ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable],video'))
      )
        return;
      e.preventDefault();
      input.current?.focus();
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    if (open) document.getElementById('hit-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);
  return (
    <div
      className="finder"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) clear();
      }}
    >
      <Icon name="search" size={19} />
      <input
        type="text"
        autoComplete="off"
        role="combobox"
        aria-label="Search the guide"
        aria-keyshortcuts="/"
        aria-expanded={open}
        aria-controls="hits"
        aria-autocomplete="list"
        aria-activedescendant={hits[active] ? 'hit-' + active : undefined}
        placeholder="Search the guide"
        ref={input}
        value={query}
        onChange={(e) => {
          set(e.target.value);
          highlight(0);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            clear();
            input.current?.blur();
          }
          if (!hits.length) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            highlight((active + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
          }
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            go(hits[active].id);
          }
        }}
      />
      {query ? (
        <button
          aria-label="Clear search"
          onClick={() => {
            clear();
            input.current?.focus();
          }}
        >
          <Icon name="close" />
        </button>
      ) : (
        <kbd>/</kbd>
      )}
      <div id="hits" role="listbox" aria-label="Search results" hidden={!open}>
        {hits.map((item, i) => (
          <button
            key={item.id}
            id={'hit-' + i}
            role="option"
            aria-selected={i === active}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => go(item.id)}
          >
            <Icon name={item.category} />
            <span>
              {item.title}
              <small>{categories[item.category]}</small>
            </span>
          </button>
        ))}
        {!hits.length && (
          <div role="status" className="nothing">
            No matching questions. Try a shorter search.
          </div>
        )}
      </div>
    </div>
  );
}
