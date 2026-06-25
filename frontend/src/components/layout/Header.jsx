import { Link, useLocation } from 'react-router-dom';

export default function Header() {
  const location = useLocation();

  return (
    <header className="sticky top-0 z-30 border-b border-primary-100 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-900">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M6 4h7a5 5 0 0 1 0 10H9v6H6V4Zm3 3v4h4a2 2 0 1 0 0-4H9Z"
                fill="white"
              />
            </svg>
          </span>
          <span className="text-base font-semibold tracking-tight text-primary-900">SmartPark</span>
        </Link>

        <nav className="flex items-center gap-1">
          <NavLink to="/" label="Discover" active={location.pathname === '/'} />
          <NavLink to="/favorites" label="Favorites" active={location.pathname === '/favorites'} />
        </nav>
      </div>
    </header>
  );
}

function NavLink({ to, label, active }) {
  return (
    <Link
      to={to}
      className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        active ? 'bg-primary-100 text-primary-900' : 'text-primary-500 hover:bg-primary-50 hover:text-primary-900'
      }`}
    >
      {label}
    </Link>
  );
}
