import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ChartColumn,
  FileText,
  Landmark,
  LayoutDashboard,
  List,
  PenLine,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../../modules/auth/AuthContext';

export function workspacePath(path: string) {
  return path.replace(/^\/admin(?=\/)/, '');
}

export const Sidebar: React.FC<{ onNavigate?: () => void }> = ({ onNavigate }) => {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const current = workspacePath(location.pathname) + location.hash;
  const groups = [
    {
      title: 'GAD Sex-Disaggregated Data',
      links: [
        { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
        { name: 'Barangay Statistics', path: '/barangay-statistics', icon: ChartColumn },
        { name: 'Data Encoding', path: '/data-encoding', icon: PenLine },
        { name: 'Record Management', path: '/barangay-statistics/records', icon: List },
        { name: 'Reports', path: '/reports', icon: FileText },
      ],
    },
    ...(isAdmin
      ? [
          {
            title: 'Administration',
            links: [{ name: 'User Administration', path: '/users', icon: UserRound }],
          },
        ]
      : []),
  ];

  return (
    <aside className="workspace-sidebar">
      <Link to="/dashboard" onClick={onNavigate} className="workspace-brand" aria-label="TAGAD dashboard">
        <span className="brand-icon">
          <Landmark size={20} aria-hidden="true" />
        </span>
        <span>
          <strong>TAGAD</strong>
          <small>Municipality of Talibon</small>
        </span>
      </Link>
      <nav aria-label="GAD workspace" className="workspace-navigation">
        {groups.map((group) => (
          <section key={group.title} className={group.title === 'Administration' ? 'navigation-admin' : undefined}>
            <h2>{group.title}</h2>
            {group.links.map(({ icon: Icon, ...link }) => {
              const active =
                current === link.path ||
                (link.path === '/dashboard' &&
                  workspacePath(location.pathname) === '/dashboard' &&
                  location.hash !== '#barangay-statistics');
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className="workspace-nav-link"
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{link.name}</span>
                </Link>
              );
            })}
          </section>
        ))}
      </nav>
      <div className="workspace-sidebar-footer">
        Gender and Development
        <br />
        <span>Administrative workspace</span>
      </div>
    </aside>
  );
};

export default Sidebar;
