import { useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { LockKeyhole, Menu, X } from 'lucide-react';
import { Logo } from '../common/Logo';
import { CommunityUnityIllustration } from '../common/CommunityUnityIllustration';
import '../../pages/public/overview.css';

const navLinks = [
  { label: 'Overview', to: '/' },
  { label: 'Demographics', to: '/demographics' },
  { label: 'Programs', to: '/public-programs' },
  { label: 'Accomplishments', to: '/public-accomplishments' },
  { label: 'Approved plans', to: '/public-plans' },
  { label: 'Feedback', to: '/feedback' },
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    setOpen(false);
  }, [pathname]);

  return <div className="public-shell">
    <header className="public-header" onKeyDown={event => {
      if (open && event.key === 'Escape') {
        setOpen(false);
        toggle.current?.focus();
      }
    }}>
      <div className="overview-container">
        <Link to="/" onClick={() => setOpen(false)}><Logo size="sm" /></Link>
        <button type="button" ref={toggle} aria-label="Toggle menu" aria-expanded={open}
          aria-controls="public-navigation" onClick={() => setOpen(!open)}>
          {open ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav id="public-navigation" aria-label="Main" className={open ? 'is-open' : undefined}>
          {navLinks.map(link => <NavLink key={link.to} to={link.to} onClick={() => setOpen(false)}>
            {link.label}
          </NavLink>)}
        </nav>
      </div>
    </header>
    <main><Outlet /></main>
    <footer className="public-footer">
      <div className="overview-container">
        <div className="public-footer-info">
          <CommunityUnityIllustration className="public-footer-art" />
          <div>
            <strong>Municipality of Talibon, Bohol</strong>
            <p>Talibon Analytics for Gender and Development (TAGAD) shares the municipality’s GAD plans, spending and results under Republic Act No. 9710.</p>
          </div>
          <div>
            <strong>Talibon Municipal Hall</strong>
            <p>Poblacion, Talibon, Bohol 6325</p>
            <a href="mailto:gad.talibon@gmail.com">gad.talibon@gmail.com</a>
          </div>
        </div>
        <div className="public-footer-bottom">
          <span>© {new Date().getFullYear()} Municipal Government of Talibon</span>
          <nav aria-label="Footer">
            {navLinks.slice(1).map(link => <Link key={link.to} to={link.to}>{link.label}</Link>)}
          </nav>
          <Link className="personnel-link" to="/login"><LockKeyhole size={14} aria-hidden />Personnel portal</Link>
        </div>
      </div>
    </footer>
  </div>;
}
