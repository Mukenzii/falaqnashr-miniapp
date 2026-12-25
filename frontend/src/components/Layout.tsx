import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { backButton } from '../lib/telegram';

const TABS = [
  { to: '/', label: 'Home', icon: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { to: '/search', label: 'Search', icon: 'M10 4a6 6 0 1 0 3.9 10.6l4.8 4.8 1.4-1.4-4.8-4.8A6 6 0 0 0 10 4z' },
  { to: '/library', label: 'Library', icon: 'M5 3h4v18H5zM11 3h4v18h-4zM17 5l3-.8 3.5 15.5-3 .8z' },
  { to: '/profile', label: 'Profile', icon: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm-8 9a8 8 0 0 1 16 0z' },
];

export function Layout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isTab = TABS.some((t) => t.to === pathname);

  // Telegram's back button on inner pages.
  useEffect(() => {
    const button = backButton;
    if (!button) return;
    const back = () => navigate(-1);
    if (isTab) button.hide();
    else {
      button.show();
      button.onClick(back);
    }
    return () => button.offClick(back);
  }, [isTab, navigate]);

  return (
    <>
      <main className="page">
        <Outlet />
      </main>
      {isTab && (
        <nav className="tabbar">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} end className="tab">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path d={t.icon} fill="currentColor" />
              </svg>
              <span>{t.label}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </>
  );
}
