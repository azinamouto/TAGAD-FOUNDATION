import { ChartColumn, CircleCheckBig, ClipboardList, FolderKanban, House, Plus, Files, UsersRound } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useRef } from 'react';
import { useAuth } from '../../modules/auth/AuthContext';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '../ui/dropdown-menu';
import { workspacePath } from './Sidebar';

const actions = [
  { label: 'Barangay counts', icon: UsersRound, path: '/data-encoding' },
  { label: 'Program', icon: FolderKanban, path: '/programs' },
  { label: 'Planned activity', icon: ClipboardList, path: '/gad-plan' },
  { label: 'Accomplishment', icon: CircleCheckBig, path: '/accomplishments' },
];

// Consume the shortcut once, so Back and reload don't reopen a dismissed form.
export function useQuickAdd(open: () => void) {
  const handled = useRef<string | null>(null);
  const { key, state, pathname, search } = useLocation();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  useEffect(() => {
    if (state?.addRecord && handled.current !== key && hasRole('ENCODER')) {
      handled.current = key;
      open();
      navigate(pathname + search, { replace: true, state: null });
    }
  }, [key, state, pathname, search, navigate, open, hasRole]);
}

export function QuickAdd({ mobile = false }: { mobile?: boolean }) {
  const { hasRole } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  if (!hasRole('ENCODER')) return null;
  return <DropdownMenu>
    <DropdownMenuTrigger className={mobile ? 'mobile-add' : 'desktop-add'} aria-label="Add new">
      <Plus size={mobile ? 24 : 19} aria-hidden />{!mobile && 'Add new'}
    </DropdownMenuTrigger>
    <DropdownMenuContent align={mobile ? 'center' : 'end'} side={mobile ? 'top' : 'bottom'} sideOffset={10}
      className="portal-theme w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-2">
      {actions.map(({ label, path, icon: Icon }) =>
        <DropdownMenuItem key={path} className="min-h-12 cursor-pointer gap-3 rounded-xl px-3 font-medium"
          onClick={() => {
            if (path === '/data-encoding') {
              if (workspacePath(pathname) === path) window.scrollTo(0, 0);
              else navigate(path);
            } else navigate(path, { state: { addRecord: true } });
          }}>
          <Icon aria-hidden className="size-5 text-primary" />{label}
        </DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>;
}

export function MobileShortcuts() {
  const current = workspacePath(useLocation().pathname);
  return <nav className="mobile-shortcuts" aria-label="Shortcuts">
    {[
      { label: 'Home', icon: House, path: '/dashboard' },
      { label: 'Charts', icon: ChartColumn, path: '/barangay-statistics' },
      null,
      { label: 'Programs', icon: FolderKanban, path: '/programs' },
      { label: 'Saved', icon: Files, path: '/barangay-statistics/records' },
    ].map(item => item
      ? <NavLink key={item.path} to={item.path} end className={current === item.path ? 'selected' : ''}>
          <item.icon size={21} aria-hidden />{item.label}
        </NavLink>
      : <QuickAdd key="add" mobile />)}
  </nav>;
}
