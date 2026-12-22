import { PortalFonts } from '../../components/common/PortalFonts';
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../modules/auth/AuthContext';
import { validateLoginInput } from '../../lib/validation/auth';
import { ArrowLeft, ArrowRight, CircleAlert, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { MunicipalStaffIllustration } from '../../components/illustrations/MunicipalStaffIllustration';
import './login.css';

type FieldErrors = Partial<Record<'email' | 'password', string>>;

/** Cursor-follow glow + slight parallax. Pointer-fine devices only; off for reduced motion. */
function usePointerEffects(rootRef: React.RefObject<HTMLElement | null>, cardRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    const card = cardRef.current;
    if (!root || !card) return;

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!finePointer.matches || reducedMotion.matches) return;

    let frame = 0;
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));

    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        card.style.setProperty('--glow-x', `${x}px`);
        card.style.setProperty('--glow-y', `${y}px`);
        card.style.setProperty('--px', clamp((x / rect.width - 0.5) * 2).toFixed(3));
        card.style.setProperty('--py', clamp((y / rect.height - 0.5) * 2).toFixed(3));
        card.dataset.pointer = 'active';
      });
    };

    const onLeave = () => {
      cancelAnimationFrame(frame);
      card.style.setProperty('--px', '0');
      card.style.setProperty('--py', '0');
      delete card.dataset.pointer;
    };

    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
    };
  }, [rootRef, cardRef]);
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const rootRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  usePointerEffects(rootRef, cardRef);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showResetHelp, setShowResetHelp] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = (location.state as any)?.from?.pathname || '/dashboard';

  const clearFieldError = (field: keyof FieldErrors) => {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMessage(null);

    const validation = validateLoginInput(email, password);
    if (!validation.isValid) {
      setErrors(validation.errors);
      const firstInvalid = validation.errors.email ? 'email' : 'password';
      document.getElementById(firstInvalid)?.focus();
      return;
    }
    setErrors({});
    setIsSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      navigate(from, { replace: true });
    } catch (err: any) {
      setErrorMessage(err?.message || 'Invalid email or password. Please check your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="pl-page" ref={rootRef}>
      <PortalFonts />
      <div className="pl-backdrop" aria-hidden="true">
        <span className="pl-orb pl-orb--violet" />
        <span className="pl-orb pl-orb--marigold" />
        <span className="pl-orb pl-orb--sky" />
        <span className="pl-orb pl-orb--violet-sm" />
      </div>

      <div className="pl-card" ref={cardRef}>
        <div className="pl-card-tint" aria-hidden="true" />
        <div className="pl-card-glow" aria-hidden="true" />
        <span className="pl-circle pl-circle--top" aria-hidden="true" />
        <span className="pl-circle pl-circle--bottom" aria-hidden="true" />

        <aside className="pl-story" aria-label="About GAD-SDD">
          <Link to="/" className="pl-brand" aria-label="GAD-SDD, Municipality of Talibon public portal">
            <img src="/portal/seal.png" alt="" width={40} height={40} className="pl-brand-seal" />
            <span className="pl-brand-text">
              <strong>GAD-SDD</strong>
              <small>Municipality of Talibon</small>
            </span>
          </Link>

          <div className="pl-story-copy">
            <p className="pl-kicker"><span aria-hidden="true" />Gender and Development</p>
            <h2 className="pl-headline">
              Better records.
              <span>Stronger communities.</span>
            </h2>
            <p className="pl-support">
              A shared workspace for gender-responsive planning, programs, and public service in Talibon.
            </p>
          </div>

          <figure className="pl-window">
            <MunicipalStaffIllustration className="pl-illustration" />
            <figcaption className="pl-sr-only">
              Three municipal office staff wearing ID lanyards, holding a clipboard, a laptop and folders, beside a wall chart, filing cabinet and plant.
            </figcaption>
          </figure>

          <p className="pl-caption">Serving all 25 mainland and island barangays.</p>
        </aside>

        <section className="pl-panel" aria-labelledby="pl-title">
          <div className="pl-form-wrap">
            <Link to="/" className="pl-return">
              <ArrowLeft size={15} strokeWidth={2} aria-hidden="true" />
              Return to public portal
            </Link>

            <header className="pl-heading">
              <h1 id="pl-title">Personnel sign in</h1>
              <p>Use your official municipal account to continue.</p>
            </header>

            {errorMessage && (
              <div className="pl-alert" role="alert">
                <CircleAlert size={18} strokeWidth={2} aria-hidden="true" />
                <div>
                  <p className="pl-alert-title">We couldn’t sign you in</p>
                  <p>{errorMessage}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="pl-form" aria-busy={isSubmitting} noValidate>
              <div className="pl-field">
                <label htmlFor="email">Email address</label>
                <div className={`pl-input${errors.email ? ' has-error' : ''}`}>
                  <Mail size={18} strokeWidth={1.7} aria-hidden="true" className="pl-input-icon" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    inputMode="email"
                    placeholder="name@talibon.gov.ph"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); clearFieldError('email'); }}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={isSubmitting}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                  />
                </div>
                {errors.email && (
                  <p id="email-error" className="pl-field-error">
                    <CircleAlert size={14} strokeWidth={2.2} aria-hidden="true" />
                    {errors.email}
                  </p>
                )}
              </div>

              <div className="pl-field">
                <label htmlFor="password">Password</label>
                <div className={`pl-input pl-input--password${errors.password ? ' has-error' : ''}`}>
                  <LockKeyhole size={18} strokeWidth={1.7} aria-hidden="true" className="pl-input-icon" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                    autoComplete="current-password"
                    disabled={isSubmitting}
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                  />
                  <button
                    type="button"
                    className="pl-toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-controls="password"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={isSubmitting}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {errors.password && (
                  <p id="password-error" className="pl-field-error">
                    <CircleAlert size={14} strokeWidth={2.2} aria-hidden="true" />
                    {errors.password}
                  </p>
                )}
              </div>

              <div className="pl-forgot-row">
                <button
                  type="button"
                  className="pl-forgot"
                  onClick={() => setShowResetHelp((v) => !v)}
                  aria-expanded={showResetHelp}
                  aria-controls="pl-reset-help"
                >
                  Forgot password?
                </button>
              </div>
              {showResetHelp && (
                <p id="pl-reset-help" className="pl-reset-help">
                  Password resets are handled by your GAD-SDD system administrator. Contact the Municipal GAD Office to reset your account.
                </p>
              )}

              <button type="submit" disabled={isSubmitting} className="pl-submit">
                {isSubmitting ? (
                  <>
                    <LoaderCircle size={18} strokeWidth={2.2} aria-hidden="true" className="pl-spin" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <ArrowRight size={18} strokeWidth={2.2} aria-hidden="true" />
                  </>
                )}
              </button>
              <span className="pl-sr-only" aria-live="polite">{isSubmitting ? 'Signing in' : ''}</span>
            </form>

            <p className="pl-note">
              For authorized municipal personnel only. Citizens don’t need an account to view the public portal.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
};
