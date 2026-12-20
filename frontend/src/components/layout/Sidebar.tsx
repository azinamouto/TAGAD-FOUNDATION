import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChartColumn, CircleCheckBig, SquarePlus, Database, FileText, FolderKanban, LayoutDashboard,
  UserRoundCog, Landmark, Users, PanelLeftClose, PanelLeftOpen, Table2, Files, ClipboardList } from 'lucide-react';
import { useAuth } from '../../modules/auth/AuthContext';

export function workspacePath(path: string) {
  return path.replace(/^\/admin(?=\/)/, '');
}

export const Sidebar: React.FC<{ onNavigate?: () => void; collapsed?: boolean; onToggle?: () => void }> = ({ onNavigate, collapsed, onToggle }) => {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const current = workspacePath(location.pathname);
  const groups = [
    { title: 'Barangay data', links: [
      { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { name: 'Barangay Statistics', path: '/barangay-statistics', icon: ChartColumn },
      { name: 'Add counts', path: '/data-encoding', icon: SquarePlus },
      { name: 'Saved records', path: '/barangay-statistics/records', icon: Files },
      { name: 'Reports', path: '/reports', icon: FileText },
    ] },
    { title: 'Programs & registry', links: [
      { name: 'Beneficiary Registry', path: '/beneficiaries', icon: Users },
      { name: 'Programs', path: '/programs', icon: FolderKanban },
      { name: 'GAD Plans', path: '/gad-plan', icon: ClipboardList },
      { name: 'Accomplishments', path: '/accomplishments', icon: CircleCheckBig },
    ] },
    ...(isAdmin ? [{ title: 'Administration', links: [
      { name: 'Datasets', path: '/datasets', icon: Database },
      { name: 'Table Builder', path: '/table-builder', icon: Table2 },
      { name: 'User accounts', path: '/users', icon: UserRoundCog }] }] : []),
  ];
  return (
    <aside className="workspace-sidebar">
      <Link to="/dashboard" onClick={onNavigate} className="workspace-brand">
        <span className="brand-icon"><Landmark size={26} aria-hidden="true" /></span>
        <span><strong>GAD-SDD</strong>{' '}<small>Municipality of Talibon</small></span>
      </Link>
      <nav id={onToggle ? "desktop-menu" : undefined} aria-label="GAD workspace" className="workspace-navigation">
        {groups.map(group => (
          <section key={group.title} className={group.title === 'Administration' ? 'navigation-admin' : undefined}>
            <h2>{group.title}</h2>
            {group.links.map(({ icon: Icon, ...link }) => {
              const active = current === link.path;
              return <Link key={link.path} to={link.path} onClick={onNavigate} aria-current={active ? 'page' : undefined} className="workspace-nav-link" aria-label={link.name}>
                <Icon size={20} aria-hidden="true" /><span>{link.name}</span>
              </Link>;
            })}
          </section>
        ))}
      </nav>
      {onToggle && <div className="workspace-sidebar-footer">
        <button type="button" onClick={onToggle} aria-expanded={!collapsed} aria-controls="desktop-menu"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : undefined}>
          {collapsed ? <PanelLeftOpen size={21} /> : <><PanelLeftClose size={21} />Collapse sidebar</>}
        </button>
      </div>}
    </aside>
  );
};
export default Sidebar;
