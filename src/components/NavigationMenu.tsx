import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { CircleUserRound, ListChecks, Users } from 'lucide-react';

const tabs = [
  { to: '/my-lists', label: 'My Lists', icon: ListChecks, paths: ['/my-lists', '/grocery-list/'] },
  { to: '/shared-lists', label: 'Shared', icon: Users, paths: ['/shared-lists'] },
  { to: '/profile', label: 'Profile', icon: CircleUserRound, paths: ['/profile'] },
];

const NavigationMenu: React.FC = () => {
  const { pathname } = useLocation();
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const update = () => setTyping(!!document.activeElement?.matches('input, textarea, select'));
    const updateAfterBlur = () => setTimeout(update);
    // Removing a focused field (e.g. saving a rename with Enter) fires no focusout, so also recheck on keyup, pointerup and resize.
    const events = ['focusin', 'keyup', 'pointerup'] as const;
    events.forEach(event => document.addEventListener(event, update));
    document.addEventListener('focusout', updateAfterBlur);
    window.addEventListener('resize', update);
    return () => {
      events.forEach(event => document.removeEventListener(event, update));
      document.removeEventListener('focusout', updateAfterBlur);
      window.removeEventListener('resize', update);
    };
  }, []);

  if (typing) return null;

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <ul className="mx-auto flex max-w-md">
        {tabs.map(({ to, label, icon: Icon, paths }) => {
          const active = paths.some(path => pathname.startsWith(path));
          return (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 py-2 text-xs font-medium ${active ? 'text-green-700' : 'text-gray-500'}`}
              >
                <Icon size={24} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
                {label}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default NavigationMenu;
