import React from 'react';
import { useLocation } from 'react-router-dom';
import { LogOut, Menu } from 'lucide-react';
import { useAuth } from '../../modules/auth/AuthContext';
import { formatRole } from '../../lib/utils/cn';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '../ui/dropdown-menu';
import { workspacePath } from './Sidebar';

const titles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/barangay-statistics': 'Barangay Statistics',
  '/barangay-statistics/records': 'Record Management',
  '/data-encoding': 'Data Encoding',
  '/beneficiaries': 'Beneficiary Registry',
  '/programs': 'Programs and Services',
  '/accomplishments': 'Accomplishments',
  '/gad-plan': 'GAD Plans and Budgets',
  '/reports': 'Reports',
  '/users': 'User Administration',
};

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export const TopBar: React.FC<{ onOpenNavigation: () => void }> = ({ onOpenNavigation }) => {
  const { user, roles, logout } = useAuth();
  const { pathname } = useLocation();
  const pageTitle = titles[workspacePath(pathname)] || 'GAD Workspace';
  const displayName = user?.full_name || user?.email || 'Account';
  const roleText = roles.map(formatRole).join(', ');
  const rawOffice: any = user?.office;
  const officeCode =
    typeof rawOffice === 'string'
      ? rawOffice
      : typeof rawOffice?.code === 'string'
        ? rawOffice.code
        : typeof rawOffice?.code?.code === 'string'
          ? rawOffice.code.code
          : '';
  const officeFullName =
    typeof rawOffice === 'string'
      ? rawOffice
      : typeof rawOffice?.name === 'string'
        ? rawOffice.name
        : typeof rawOffice?.name?.name === 'string'
          ? rawOffice.name.name
          : officeCode;
  const metaLine = [roleText, officeCode || officeFullName].filter(Boolean).join(' · ');

  return (
    <header className="workspace-header">
      <div className="workspace-heading">
        <button
          className="workspace-icon-button mobile-navigation-toggle"
          onClick={onOpenNavigation}
          aria-label="Open navigation"
          aria-haspopup="dialog"
        >
          <Menu size={20} />
        </button>
        <nav aria-label="Breadcrumb" className="text-sm truncate">
          <span className="text-[var(--muted-foreground)]">GAD workspace</span>
          <span className="mx-1.5 text-[var(--muted-foreground)]" aria-hidden="true">/</span>
          <span className="font-semibold text-[var(--foreground)]">{pageTitle}</span>
        </nav>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger className="workspace-account" aria-label="Account menu">
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--info-bg)] text-xs font-semibold text-[var(--primary)]"
            aria-hidden="true"
          >
            {getInitials(user?.full_name, user?.email)}
          </span>
          <span className="min-w-0 text-left">
            <span className="block truncate font-semibold text-[var(--foreground)] leading-tight">
              {displayName}
            </span>
            <span className="block truncate text-xs text-[var(--muted-foreground)] leading-tight mt-0.5">
              {metaLine}
            </span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="portal-theme max-w-[calc(100vw-2rem)] min-w-56 p-2">
          {officeFullName && (
            <p className="px-2 py-2 text-xs text-[var(--muted-foreground)] break-words border-b border-[var(--border)] mb-1">
              {officeFullName}
            </p>
          )}
          <DropdownMenuItem onClick={() => logout()} className="min-h-11 cursor-pointer px-3">
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
};
