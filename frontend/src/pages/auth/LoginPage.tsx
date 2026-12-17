import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../modules/auth/AuthContext';
import { validateLoginInput } from '../../lib/validation/auth';
import { ArrowLeft, ArrowRight, CircleAlert, Info, Landmark, LockKeyhole, Mail } from 'lucide-react';
import './login.css';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = (location.state as any)?.from?.pathname || '/dashboard';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const validation = validateLoginInput(email, password);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setIsSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      navigate(from, { replace: true });
    } catch (err: any) {
      setErrorMessage(err.message || 'Invalid email or password. Please verify your credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="personnel-login">
      <div className="personnel-login-shell">
        <aside className="personnel-login-story" aria-label="About TAGAD">
          <Link to="/" className="personnel-login-brand" aria-label="TAGAD public portal">
            <span className="personnel-login-brand-icon"><Landmark size={24} strokeWidth={1.5} aria-hidden="true" /></span>
            <span><strong>TAGAD</strong><small>Municipality of Talibon</small></span>
          </Link>

          <div className="personnel-login-story-copy">
            <p className="personnel-login-eyebrow"><span aria-hidden="true" />Gender and Development</p>
            <h2>Better records.<br /><span>Stronger communities.</span></h2>
            <p>A shared workspace for gender-responsive planning, programs, and public service in Talibon.</p>
          </div>

          <img className="personnel-login-art" src="/overview-community.svg" width="600" height="350" alt="Community members talking together and sharing drinks." />
          <p className="personnel-login-story-footer">Serving all 25 mainland and island barangays.</p>
        </aside>

        <section className="personnel-login-panel" aria-labelledby="personnel-login-title">
          <div className="personnel-login-form-wrap">
            <div className="personnel-login-heading">
              <span className="personnel-login-access-icon"><LockKeyhole size={21} strokeWidth={1.6} aria-hidden="true" /></span>
              <p className="personnel-login-kicker">Personnel access</p>
              <h1 id="personnel-login-title">Personnel sign in</h1>
              <p>Enter your official account details to continue.</p>
            </div>

            {errorMessage && (
              <div className="personnel-login-error" role="alert">
                <CircleAlert size={18} aria-hidden="true" />
                <p>{errorMessage}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="personnel-login-form" aria-busy={isSubmitting}>
              <div className="personnel-login-field">
                <label htmlFor="email">Email address</label>
                <div className={`personnel-login-input-wrap ${errors.email ? 'has-error' : ''}`}>
                  <Mail size={18} strokeWidth={1.6} aria-hidden="true" />
                  <input
                    id="email"
                    type="email"
                    placeholder="user@talibon.gov.ph"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                  />
                </div>
                {errors.email && <p id="email-error" className="personnel-login-field-error" role="alert">{errors.email}</p>}
              </div>

              <div className="personnel-login-field">
                <label htmlFor="password">Password</label>
                <div className={`personnel-login-input-wrap ${errors.password ? 'has-error' : ''}`}>
                  <LockKeyhole size={18} strokeWidth={1.6} aria-hidden="true" />
                  <input
                    id="password"
                    type="password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                  />
                </div>
                {errors.password && <p id="password-error" className="personnel-login-field-error" role="alert">{errors.password}</p>}
              </div>

              <button type="submit" disabled={isSubmitting} className="personnel-login-submit">
                <span>{isSubmitting ? 'Signing in...' : 'Sign in'}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </form>

            <div className="personnel-login-development">
              <Info size={17} aria-hidden="true" />
              <div><p>Development account</p><span>admin@talibon.gov.ph</span></div>
            </div>

            <Link to="/" className="personnel-login-return"><ArrowLeft size={16} aria-hidden="true" />Return to public portal</Link>
          </div>
        </section>
      </div>
      <p className="personnel-login-footer">Talibon Analytics for Gender and Development</p>
    </main>
  );
};
