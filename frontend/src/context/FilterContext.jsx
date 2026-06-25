import { createContext, useContext, useMemo, useState } from 'react';

const FilterContext = createContext(null);

export function FilterProvider({ children }) {
  const [sortBy, setSortBy] = useState('best'); // 'best' | 'cheapest' | 'closest' | 'availability'
  const [mode, setMode] = useState('standard'); // 'standard' | 'accessibility'
  const [radius, setRadius] = useState(3000);

  const value = useMemo(
    () => ({ sortBy, setSortBy, mode, setMode, radius, setRadius }),
    [sortBy, mode, radius]
  );

  return <FilterContext.Provider value={value}>{children}</FilterContext.Provider>;
}

export function useFilters() {
  const context = useContext(FilterContext);
  if (!context) {
    throw new Error('useFilters must be used within a FilterProvider');
  }
  return context;
}
