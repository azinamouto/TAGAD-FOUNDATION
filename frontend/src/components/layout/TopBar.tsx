import React from 'react';
import { useLocation } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, CalendarDays, ALargeSmall } from 'lucide-react';
import { useAuth } from '../../modules/auth/AuthContext';
import { formatRole } from '../../lib/utils/cn';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '../ui/dropdown-menu';
import { QuickAdd } from './QuickAdd';
import { workspacePath } from './Sidebar';

const titles: Record<string, string> = {
  '/dashboard': 'Dashboard', '/barangay-statistics': 'Barangay Statistics',
  '/barangay-statistics/records': 'Saved records',
  '/data-encoding': 'Add counts', '/beneficiaries': 'Beneficiary Registry', '/programs': 'Programs and Services',
  '/accomplishments': 'Accomplishments', '/gad-plan': 'GAD Plans and Budgets',
  '/datasets': 'Datasets', '/table-builder': 'Table Builder',
  '/reports': 'Reports', '/users': 'User accounts',
};
export const TopBar: React.FC<{ onOpenNavigation: () => void; largeText: boolean; onToggleText: () => void }> = ({ onOpenNavigation, largeText, onToggleText }) => {
  const { user, roles, logout } = useAuth();
  const { pathname } = useLocation();
  const account = user?.full_name || user?.email || '';
  const initials = account.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  const today = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Manila', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return (
    <header className="workspace-header">
      <div className="workspace-heading">
        <button className="workspace-icon-button mobile-navigation-toggle" onClick={onOpenNavigation} aria-label="Open navigation menu" aria-haspopup="dialog"><Menu size={20} /><span>Menu</span></button>
        <p className="font-semibold">{titles[workspacePath(pathname)] || 'GAD Workspace'}</p>
        <div className="workspace-date"><CalendarDays size={20} aria-hidden />{today}</div>
      </div>
      <QuickAdd />
      <button type="button" className="text-size-toggle" onClick={onToggleText} aria-pressed={largeText} aria-label="Larger text" title="Larger text">
        <ALargeSmall size={24} aria-hidden /><span>Larger text</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger className="workspace-account">
          <span className="sr-only">Account menu</span>
          <span className="workspace-avatar" aria-hidden="true">{initials}</span>
          <span className="min-w-0 text-left"><span className="block font-medium">{account}</span>{' '}<span className="block text-sm text-muted-foreground">{roles.map(formatRole).join(', ')}</span></span>
          <ChevronDown size={16} className="shrink-0" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="portal-theme max-w-[calc(100vw-2rem)] min-w-56 p-2">
          <p className="px-2 py-2 font-semibold break-words sm:hidden">{account}</p>
          {user?.office?.name && <p className="px-2 py-3 text-sm break-words">{user.office.name}</p>}
          <DropdownMenuItem onClick={() => logout()} className="min-h-11 cursor-pointer px-3"><LogOut size={18} aria-hidden="true" />Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
};
