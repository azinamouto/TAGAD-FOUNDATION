import { PortalFonts } from '../common/PortalFonts';
import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Logo } from '../common/Logo';
import '../../pages/public/public-portal.css';

const NAV_LINKS = [
  { label: 'Overview', to: '/' },
  { label: 'Demographics', to: '/demographics' },
  { label: 'Programs', to: '/public-programs' },
  { label: 'Accomplishments', to: '/public-accomplishments' },
  { label: 'Approved plans', to: '/public-plans' },
  { label: 'Feedback', to: '/feedback' },
];

export const PublicLayout: React.FC = () => {
  return (
    <div className="gad-public-shell">
      <PortalFonts />
      <header className="gad-pub-header">
        <div className="gad-pub-header-inner">
          <Link to="/" aria-label="GAD-SDD Municipality of Talibon home">
            <Logo />
          </Link>

          <nav className="gad-pub-nav" aria-label="Public transparency portal">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className="gad-pub-nav-link"
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <Link to="/login" className="gad-pub-personnel-btn">
            <span>Personnel portal</span>
            <img
              src="/portal/open-portal.svg"
              alt=""
              width={15}
              height={15}
              aria-hidden="true"
            />
          </Link>
        </div>
      </header>

      <main className="gad-pub-main-wrap">
        <Outlet />
      </main>

      <footer className="gad-pub-footer">
        <div className="gad-pub-footer-inner">
          <div className="gad-pub-footer-top">
            <div className="gad-pub-footer-brand">
              <p className="gad-pub-footer-title">GAD-SDD</p>
              <p className="gad-pub-footer-sub">Municipality of Talibon, Bohol</p>
            </div>
            <div className="gad-pub-footer-contact">
              <p className="gad-pub-footer-address">
                Municipal Hall, Poblacion, Talibon, Bohol 6325
              </p>
              <p className="gad-pub-footer-email">gad.talibon@gmail.com</p>
            </div>
          </div>
          <div className="gad-pub-footer-divider" role="separator" />
          <p className="gad-pub-footer-legal">{`PUBLIC TRANSPARENCY  /  RA 9710`}</p>
        </div>
      </footer>
    </div>
  );
};
