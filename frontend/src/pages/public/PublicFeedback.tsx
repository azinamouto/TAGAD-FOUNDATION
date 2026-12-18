import { useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import { PublicPage } from './PublicPage';

const prompts = {
  'Program Inquiry': 'Which program are you interested in? What would you like to know?',
  'Barangay Suggestion': 'What would help your barangay? Tell us about your idea.',
  'Gender Issue Report': 'Describe your concern without including anyone’s private details.',
  'Transparency Question': 'Which plan, budget or report would you like to ask about?',
  'General Feedback': 'What worked well? What could we improve?',
};

export function PublicFeedback() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [length, setLength] = useState(0);
  const [topic, setTopic] = useState<keyof typeof prompts>('Program Inquiry');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const field = (key: string) => String(values.get(key) ?? '').trim();
    if (!field('name')) return setError('Enter your full name.');
    if (field('message').length < 10) return setError('Please enter at least 10 characters in your message.');

    setLoading(true);
    setError('');
    try {
      const response = await publicApi.submitFeedback({
        name: field('name'), email: field('email'), subject: field('subject'), message: field('message'),
      });
      setSuccess(response.message || 'Your feedback has been submitted successfully.');
      form.reset();
      setTopic('Program Inquiry');
      setLength(0);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'We couldn’t submit your feedback. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return <PublicPage title={<>Share your <mark>feedback</mark></>}
    intro="Have a question or an idea for your barangay? Send it to Talibon’s GAD team.">
    <div className="public-feedback">
      <div className="overview-card">
        <h2>Send a message</h2>
        <form onSubmit={handleSubmit} onChange={() => { setError(''); setSuccess(''); }}>
          <fieldset disabled={loading}>
            <div className="public-contact-fields">
              <label>Full name<input id="feedback-name" name="name" autoComplete="name" required maxLength={255} placeholder="Your full name" /></label>
              <label>Email address<input id="feedback-email" name="email" type="email" autoComplete="email" required maxLength={255} placeholder="you@example.com" /></label>
            </div>
            <label>Topic
              <select id="feedback-category" name="subject" value={topic}
                onChange={event => setTopic(event.target.value as keyof typeof prompts)}>
                <option value="Program Inquiry">Program inquiry and eligibility</option>
                <option value="Barangay Suggestion">Barangay project suggestion</option>
                <option value="Gender Issue Report">Community gender issue</option>
                <option value="Transparency Question">Budget and transparency</option>
                <option value="General Feedback">General feedback</option>
              </select>
            </label>
            <label>Message
              <textarea id="feedback-message" name="message" required rows={5} maxLength={10000}
                placeholder={prompts[topic]} aria-describedby="message-hint"
                onChange={e => setLength(e.target.value.length)} />
            </label>
            <div id="message-hint">At least 10 characters <span>{length.toLocaleString()} / 10,000</span></div>
            {error && <p role="alert">{error}</p>}
            {success && <p role="status"><CheckCircle2 size={18} aria-hidden />{success}</p>}
            <button type="submit" className="overview-button public-primary">
              <Send size={16} aria-hidden />{loading ? 'Submitting…' : 'Submit message'}
            </button>
          </fieldset>
        </form>
      </div>
      <aside className="overview-card">
        <h2>Other ways to reach us</h2>
        <ul>
          <li><span className="overview-icon"><MapPin size={17} aria-hidden /></span>
            <div><h3>Municipal Hall of Talibon</h3>Executive Building, Poblacion, Talibon, Bohol 6325</div></li>
          <li><span className="overview-icon"><Mail size={17} aria-hidden /></span>
            <div><h3>Email</h3><a href="mailto:gad.talibon@gmail.com">gad.talibon@gmail.com</a></div></li>
          <li><span className="overview-icon"><Phone size={17} aria-hidden /></span>
            <div><h3>Telephone</h3><a href="tel:+63385159000">(038) 515-9000</a></div></li>
          <li><span className="overview-icon"><Clock size={17} aria-hidden /></span>
            <div><h3>Office hours</h3>Monday – Friday, 8 AM – 5 PM</div></li>
        </ul>
      </aside>
    </div>
  </PublicPage>;
}
