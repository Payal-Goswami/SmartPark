import { useFilters } from '../../context/FilterContext';

const SORT_OPTIONS = [
  { value: 'best', label: 'Best overall' },
  { value: 'cheapest', label: 'Cheapest' },
  { value: 'closest', label: 'Closest' },
  { value: 'availability', label: 'Best availability' },
];

export default function FilterBar() {
  const { sortBy, setSortBy, mode, setMode } = useFilters();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary-100 bg-white px-4 py-3 sm:px-6">
      <div className="flex flex-wrap gap-1.5">
        {SORT_OPTIONS.map((option) => (
          <button
            key={option.value}
            onClick={() => setSortBy(option.value)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
              sortBy === option.value
                ? 'bg-primary-900 text-white'
                : 'bg-primary-50 text-primary-600 hover:bg-primary-100'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <button
        onClick={() => setMode(mode === 'standard' ? 'accessibility' : 'standard')}
        className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
          mode === 'accessibility'
            ? 'border-accent bg-accent-50 text-accent-700'
            : 'border-primary-200 text-primary-600 hover:bg-primary-50'
        }`}
        aria-pressed={mode === 'accessibility'}
        title="Prioritizes shortest walking distance"
      >
        <AccessibilityIcon />
        Accessibility mode
      </button>
    </div>
  );
}

function AccessibilityIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="4" r="2" fill="currentColor" />
      <path
        d="M4 9h16M12 9v5l-3 7M12 14l3 7M9 12h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
