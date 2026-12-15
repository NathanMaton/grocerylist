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
    // Hide only while the on-screen keyboard is up: it shrinks the WebView by well over 100px. A field can stay
    // focused after the keyboard is dismissed, and removing a focused field fires no focusout.
    let full = { width: window.innerWidth, height: window.innerHeight };
    const update = () => {
      const { innerWidth: width, innerHeight: height } = window;
      if (width !== full.width || height > full.height) full = { width, height };
      const focused = !!document.activeElement?.matches('input, textarea, select');
      setTyping(focused && height < full.height - 100);
    };
    const updateAfterBlur = () => setTimeout(update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', updateAfterBlur);
    window.addEventListener('resize', update);
    return () => {
      document.removeEventListener('focusin', update);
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
