import React, { useState } from 'react';
import { publicApi } from '../../api/publicApi';
import { PublicPageHeader } from './PublicPortalUI';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PublicFeedback: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const [emailTouched, setEmailTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEmailInvalid =
    emailTouched && email.trim().length > 0 && !EMAIL_PATTERN.test(email.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailTouched(true);

    if (!name.trim() || !email.trim() || !subject || !message.trim()) {
      setErrorMessage('Please complete all required fields.');
      return;
    }

    if (!EMAIL_PATTERN.test(email.trim())) {
      setErrorMessage('Enter a complete email address, such as name@example.com.');
      return;
    }

    try {
      setLoading(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      const res = await publicApi.submitFeedback({
        name: name.trim(),
        email: email.trim(),
        subject,
        message: message.trim(),
      });

      setSuccessMessage(res.message || 'Your feedback has been submitted successfully.');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      setEmailTouched(false);
    } catch (err: any) {
      console.error('Feedback submission error:', err);
      setErrorMessage(
        err?.response?.data?.error?.message || 'Failed to submit feedback. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="gad-pub-container">
      <PublicPageHeader
        kicker="05 / CONTACT AND FEEDBACK"
        title="Feedback"
        description="Ask about Talibon’s GAD initiatives or tell the municipality what could be improved."
      />

      <div className="gad-pub-feedback-layout">
        {/* GFPS Focal Desk card */}
        <aside className="gad-pub-focal-card" aria-labelledby="gfps-focal-heading">
          <div
            className="gad-pub-icon-box-36 gad-pub-icon-box-36-white"
            aria-hidden="true"
          >
            <img src="/portal/sector-users.svg" alt="" width={18} height={18} />
          </div>

          <div className="gad-pub-heading-group">
            <h2 id="gfps-focal-heading" className="gad-pub-h2">
              GFPS Focal Desk
            </h2>
            <p className="gad-pub-sub">Gender and Development Focal Point System</p>
          </div>

          <div className="gad-pub-focal-divider" />

          <div className="gad-pub-contact-item">
            <img
              src="/portal/contact-phone.svg"
              alt=""
              width={20}
              height={20}
              aria-hidden="true"
            />
            <div>
              <p className="gad-pub-contact-label">Phone</p>
              <p className="gad-pub-contact-val">(038) 515-9000</p>
            </div>
          </div>

          <div className="gad-pub-contact-item">
            <img
              src="/portal/contact-clock.svg"
              alt=""
              width={20}
              height={20}
              aria-hidden="true"
            />
            <div>
              <p className="gad-pub-contact-label">Office hours</p>
              <p className="gad-pub-contact-val">Mon–Fri, 8 AM–5 PM</p>
            </div>
          </div>

          <div className="gad-pub-contact-item">
            <img
              src="/portal/contact-mail.svg"
              alt=""
              width={20}
              height={20}
              aria-hidden="true"
            />
            <div>
              <p className="gad-pub-contact-label">Email</p>
              <p className="gad-pub-contact-val">gad.talibon@gmail.com</p>
            </div>
          </div>
        </aside>

        {/* Send feedback form card */}
        <section
          className="gad-pub-feedback-form-card"
          aria-labelledby="send-feedback-heading"
        >
          <div className="gad-pub-heading-group">
            <h2 id="send-feedback-heading" className="gad-pub-h2">
              Send feedback
            </h2>
            <p className="gad-pub-sub">All fields are required.</p>
          </div>

          {successMessage && (
            <div role="status" className="gad-pub-alert-success">
              {successMessage}
            </div>
          )}

          {errorMessage && (
            <div role="alert" className="gad-pub-alert-error">
              {errorMessage}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            noValidate
            style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%' }}
          >
            <div className="gad-pub-form-grid-2">
              <div className="gad-pub-field">
                <label htmlFor="feedback-name" className="gad-pub-label">
                  Name
                </label>
                <input
                  id="feedback-name"
                  type="text"
                  required
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="gad-pub-input"
                />
              </div>

              <div className="gad-pub-field">
                <label htmlFor="feedback-email" className="gad-pub-label">
                  Email
                </label>
                <input
                  id="feedback-email"
                  type="email"
                  required
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setEmailTouched(true)}
                  aria-invalid={isEmailInvalid || undefined}
                  aria-describedby={isEmailInvalid ? 'feedback-email-error' : undefined}
                  className={`gad-pub-input ${isEmailInvalid ? 'gad-pub-input-invalid' : ''}`}
                />
                {isEmailInvalid && (
                  <p id="feedback-email-error" className="gad-pub-field-error">
                    Enter a complete email address, such as name@example.com.
                  </p>
                )}
              </div>
            </div>

            <div className="gad-pub-field">
              <label htmlFor="feedback-category" className="gad-pub-label">
                Topic
              </label>
              <div className="gad-pub-select-wrap">
                <select
                  id="feedback-category"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className={`gad-pub-select ${!subject ? 'gad-pub-select-placeholder' : ''}`}
                >
                  <option value="" disabled>
                    Select a topic
                  </option>
                  <option value="Program Inquiry">
                    Program Inquiry &amp; Beneficiary Qualifications
                  </option>
                  <option value="Barangay Suggestion">
                    Barangay GAD Project Suggestion
                  </option>
                  <option value="Gender Issue Report">
                    Report Community Gender Issue
                  </option>
                  <option value="Transparency Question">
                    Budget &amp; Transparency Question
                  </option>
                  <option value="General Feedback">General Feedback</option>
                </select>
                <img
                  src="/portal/chevron.svg"
                  alt=""
                  width={16}
                  height={16}
                  aria-hidden="true"
                  className="gad-pub-select-chevron"
                />
              </div>
            </div>

            <div className="gad-pub-field">
              <label htmlFor="feedback-message" className="gad-pub-label">
                Message
              </label>
              <textarea
                id="feedback-message"
                required
                rows={4}
                placeholder="Write your feedback here"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="gad-pub-textarea"
              />
            </div>

            <p style={{ fontSize: 13, lineHeight: '18px', color: '#5f5875' }}>
              Please do not include sensitive personal information.
            </p>

            <div>
              <button
                type="submit"
                disabled={loading}
                className="gad-pub-btn-primary"
              >
                {loading ? 'Submitting...' : 'Submit'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
