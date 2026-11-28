import { useEffect, useRef, useState } from 'react';
import { foldVietnamese } from '../data/adminUnits';
import { t } from '../i18n';

const MAX_SHOWN = 80;

// Options are plain strings, or { value, label, hint?, keywords?, badge? } when what is shown differs from what is
// stored, or extra words (e.g. old ward names) should match too. Matching ignores Vietnamese diacritics.
function normalizeOption(option) {
  return typeof option === 'string' ? { value: option, label: option } : option;
}

export default function SearchableSelect({
  id,
  name,
  value,
  onChange,
  options,
  placeholder,
  required,
  disabled,
  className,
}) {
  const items = options.map(normalizeOption);
  const selected = value ? items.find((o) => o.value === value) : null;
  // A value with no matching option (an old link, data still loading) is shown as is.
  const displayValue = selected ? selected.label : value || '';

  const [query, setQuery] = useState(displayValue);
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    setQuery(displayValue);
  }, [displayValue]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery(displayValue);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [displayValue]);

  const folded = foldVietnamese(query.trim());
  const typing = folded && query !== displayValue;
  const matches = typing
    ? items.filter((o) => foldVietnamese(`${o.label} ${o.keywords || ''}`).includes(folded))
    : items;
  const shown = matches.slice(0, MAX_SHOWN);

  function handleSelect(option) {
    setOpen(false);
    setQuery(option.label);
    onChange({ target: { name, value: option.value } });
  }

  return (
    <div ref={containerRef} className="relative">
      <input
        id={id}
        name={name}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={(e) => {
          setOpen(true);
          e.target.select();
        }}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        className={className}
      />
      {open && !disabled && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full min-w-56 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-lg">
          {shown.length === 0 ? (
            <li className="px-3.5 py-2.5 text-sm text-gray-400">{t('Không tìm thấy')}</li>
          ) : (
            shown.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  onClick={() => handleSelect(option)}
                  className={`block w-full px-3.5 py-2 text-left text-sm hover:bg-gray-50 ${
                    option.value === value ? 'bg-gray-50 font-medium text-gray-900' : 'text-gray-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {option.label}
                    {option.badge && (
                      <span className="rounded bg-gray-100 px-1.5 text-[11px] font-medium text-gray-500">{option.badge}</span>
                    )}
                  </span>
                  {option.hint && <span className="block truncate text-xs text-gray-500">{option.hint}</span>}
                </button>
              </li>
            ))
          )}
          {matches.length > MAX_SHOWN && (
            <li className="px-3.5 py-2 text-xs text-gray-500">{t('Gõ thêm để thu hẹp (')}{matches.length}{t(' kết quả)')}</li>
          )}
        </ul>
      )}
    </div>
  );
}
