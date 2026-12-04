import { useState } from 'react';

// A dropdown you can type in to search.
// options = [{ value: 1, label: 'Ravi Traders', sub: '9876543210' }]
export default function SearchSelect({ options, value, onChange, placeholder, emptyText = 'No match' }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');

  const selected = options.find((o) => String(o.value) === String(value));

  // Show only options that contain the typed text
  const filtered = options
    .filter((o) => `${o.label} ${o.sub || ''}`.toLowerCase().includes(text.toLowerCase()))
    .slice(0, 50);

  function pick(option) {
    onChange(option.value);
    setText('');
    setOpen(false);
  }

  function handleBlur() {
    // Typed a name but did not click? If exactly ONE option matches, choose it automatically
    if (text.trim() && filtered.length === 1) {
      pick(filtered[0]);
    } else {
      setText('');
      setOpen(false);
    }
  }

  return (
    <div className="search-select">
      <input
        value={open ? text : selected?.label || ''}
        placeholder={selected ? selected.label : placeholder}
        onFocus={() => { setText(''); setOpen(true); }}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onBlur={handleBlur}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); if (filtered[0]) pick(filtered[0]); }
          if (e.key === 'Escape') { setText(''); setOpen(false); }
        }}
      />

      {open && (
        <div className="search-select-menu">
          {filtered.map((o) => (
            <div
              key={o.value}
              className={`search-select-option ${String(o.value) === String(value) ? 'selected' : ''}`}
              // onMouseDown (not onClick) so the input does not lose focus before we pick
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}
            >
              <div>{o.label}</div>
              {o.sub && <div className="muted small-text">{o.sub}</div>}
            </div>
          ))}
          {filtered.length === 0 && <div className="search-select-empty">{emptyText}</div>}
        </div>
      )}
    </div>
  );
}