import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, LayoutDashboard } from 'lucide-react';
import { PAGE_ROUTES } from '@/routes/config';

const SearchBar = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);

  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return PAGE_ROUTES.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.label.toLowerCase().includes(q) ||
        r.path.toLowerCase().includes(q),
    );
  }, [query]);

  const handleSelect = (path: string) => {
    setQuery('');
    setIsFocused(false);
    navigate(path);
  };

  return (
    <div className="relative hidden md:block">
      <div className="flex items-center bg-base-100 border border-base-300 rounded-lg px-2.5 h-8 w-52 xl:w-64 shadow-xs transition-all focus-within:ring-1 ring-primary">
        <Search size={14} className="opacity-65 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => window.setTimeout(() => setIsFocused(false), 180)}
          placeholder="ค้นหาหน้า / Search pages..."
          className="bg-transparent outline-none px-2 w-full text-xs"
        />
      </div>

      {isFocused && filteredResults.length > 0 ? (
        <ul className="absolute right-0 mt-1.5 w-64 bg-base-100 border border-base-300 rounded-xl shadow-lg p-1.5 z-50 space-y-0.5">
          {filteredResults.map((item) => {
            const IconComp = item.icon || LayoutDashboard;
            return (
              <li key={item.path}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(item.path);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs hover:bg-base-200 transition-colors"
                >
                  <IconComp size={15} className="text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{item.title}</div>
                    <div className="text-[11px] opacity-60 truncate">{item.path}</div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
};

export default SearchBar;
