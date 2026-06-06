import { useState } from 'react';
import { Mail, Phone, MapPin, Send, Video, ChevronDown } from 'lucide-react';
import apiService from '../services/apiService';
import './Contact.css';

const SERVICES = [
  'Logistics Management', 'Fleet Tracking', 'Driver Management',
  'Route Optimization', 'Compliance & Reporting', 'Custom Software',
  'IT Infrastructure', 'Cloud Solutions',
];

const PREFERRED_TIMES = ['Morning (9am–12pm)', 'Afternoon (12pm–5pm)', 'Evening (5pm–8pm)', 'Flexible'];

const Contact = () => {
  const [activeTab, setActiveTab] = useState('contact');

  // ── Contact form state ────────────────────────────────────────────────────
  const [contactData, setContactData] = useState({ name: '', email: '', phone: '', message: '' });
  const [contactStatus, setContactStatus] = useState('idle');

  // ── Demo request form state ───────────────────────────────────────────────
  const [demoData, setDemoData] = useState({
    name: '', email: '', phone: '', company: '',
    servicesInterested: [], preferredTime: '', message: '',
  });
  const [demoStatus, setDemoStatus] = useState('idle');
  const [demoError, setDemoError] = useState('');

  const handleContactChange = (e) => {
    setContactData({ ...contactData, [e.target.name]: e.target.value });
  };

  const handleContactSubmit = (e) => {
    e.preventDefault();
    setContactStatus('sending');
    setTimeout(() => {
      setContactStatus('success');
      setContactData({ name: '', email: '', phone: '', message: '' });
      setTimeout(() => setContactStatus('idle'), 3000);
    }, 1500);
  };

  const handleDemoChange = (e) => {
    const { name, value } = e.target;
    setDemoData(prev => ({ ...prev, [name]: value }));
  };

  const toggleService = (svc) => {
    setDemoData(prev => ({
      ...prev,
      servicesInterested: prev.servicesInterested.includes(svc)
        ? prev.servicesInterested.filter(s => s !== svc)
        : [...prev.servicesInterested, svc],
    }));
  };

  const handleDemoSubmit = async (e) => {
    e.preventDefault();
    setDemoStatus('sending');
    setDemoError('');
    try {
      await apiService.submitDemoRequest(demoData);
      setDemoStatus('success');
      setDemoData({ name: '', email: '', phone: '', company: '', servicesInterested: [], preferredTime: '', message: '' });
      setTimeout(() => setDemoStatus('idle'), 4000);
    } catch (err) {
      setDemoError(err.message || 'Failed to submit. Please try again.');
      setDemoStatus('idle');
    }
  };

  return (
    <section className="section contact-section">
      <div className="container">
        <h2 className="section-title">Get In Touch</h2>

        {/* Tab toggle */}
        <div className="contact-tabs">
          <button
            className={`contact-tab ${activeTab === 'contact' ? 'active' : ''}`}
            onClick={() => setActiveTab('contact')}
          >
            <Send size={16} /> Contact Us
          </button>
          <button
            className={`contact-tab ${activeTab === 'demo' ? 'active' : ''}`}
            onClick={() => setActiveTab('demo')}
          >
            <Video size={16} /> Book a Demo
          </button>
        </div>

        {/* ── Contact form ──────────────────────────────────────────────────── */}
        {activeTab === 'contact' && (
          <div className="contact-grid">
            <div className="contact-info">
              <h3>Let's Discuss Your Project</h3>
              <p>Ready to transform your business with cutting-edge IT solutions? Contact us today for a free consultation.</p>
              <div className="contact-details">
                <div className="contact-item">
                  <div className="contact-icon"><Mail size={24} /></div>
                  <div><h4>Email</h4><p>contact@axymix.com</p></div>
                </div>
                <div className="contact-item">
                  <div className="contact-icon"><Phone size={24} /></div>
                  <div><h4>Phone</h4><p>+1 (555) 123-4567</p></div>
                </div>
                <div className="contact-item">
                  <div className="contact-icon"><MapPin size={24} /></div>
                  <div><h4>Address</h4><p>Los Angeles, CA</p></div>
                </div>
              </div>
            </div>

            <form className="contact-form card" onSubmit={handleContactSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="name">Name</label>
                  <input type="text" id="name" name="name" className="form-input"
                    placeholder="Your Name" value={contactData.name}
                    onChange={handleContactChange} required />
                </div>
                <div className="form-group">
                  <label htmlFor="email">Email</label>
                  <input type="email" id="email" name="email" className="form-input"
                    placeholder="your@email.com" value={contactData.email}
                    onChange={handleContactChange} required />
                </div>
              </div>
              <div className="form-group">
                <label htmlFor="phone">Phone</label>
                <input type="tel" id="phone" name="phone" className="form-input"
                  placeholder="+1 (555) 000-0000" value={contactData.phone}
                  onChange={handleContactChange} />
              </div>
              <div className="form-group">
                <label htmlFor="message">Message</label>
                <textarea id="message" name="message" className="form-input"
                  placeholder="Tell us about your project..."
                  value={contactData.message} onChange={handleContactChange} required />
              </div>
              <button type="submit" className="btn btn-primary submit-btn" disabled={contactStatus === 'sending'}>
                {contactStatus === 'sending' ? 'Sending...' : contactStatus === 'success' ? 'Message Sent!' : 'Send Message'}
                {contactStatus !== 'sending' && contactStatus !== 'success' && <Send size={18} />}
              </button>
            </form>
          </div>
        )}

        {/* ── Demo request form ─────────────────────────────────────────────── */}
        {activeTab === 'demo' && (
          <div className="contact-grid">
            <div className="contact-info">
              <h3>Book a Product Demo</h3>
              <p>See Axymix in action. Fill in your details and one of our team members will reach out to schedule a personalised video walkthrough.</p>
              <div className="contact-details">
                <div className="contact-item">
                  <div className="contact-icon"><Video size={24} /></div>
                  <div>
                    <h4>What to expect</h4>
                    <p>A 30–45 minute live demo tailored to your business needs.</p>
                  </div>
                </div>
                <div className="contact-item">
                  <div className="contact-icon"><Phone size={24} /></div>
                  <div>
                    <h4>How we follow up</h4>
                    <p>We'll call you to agree on a time, then send a video link.</p>
                  </div>
                </div>
              </div>
            </div>

            <form className="contact-form card" onSubmit={handleDemoSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="demo-name">Full Name</label>
                  <input type="text" id="demo-name" name="name" className="form-input"
                    placeholder="Your Name" value={demoData.name}
                    onChange={handleDemoChange} required />
                </div>
                <div className="form-group">
                  <label htmlFor="demo-email">Work Email</label>
                  <input type="email" id="demo-email" name="email" className="form-input"
                    placeholder="you@company.com" value={demoData.email}
                    onChange={handleDemoChange} required />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="demo-phone">Phone Number</label>
                  <input type="tel" id="demo-phone" name="phone" className="form-input"
                    placeholder="+1 (555) 000-0000" value={demoData.phone}
                    onChange={handleDemoChange} required />
                </div>
                <div className="form-group">
                  <label htmlFor="demo-company">Company Name</label>
                  <input type="text" id="demo-company" name="company" className="form-input"
                    placeholder="Your Company" value={demoData.company}
                    onChange={handleDemoChange} required />
                </div>
              </div>

              <div className="form-group">
                <label>Services You're Interested In</label>
                <div className="demo-service-chips">
                  {SERVICES.map(svc => (
                    <button key={svc} type="button"
                      className={`demo-chip ${demoData.servicesInterested.includes(svc) ? 'selected' : ''}`}
                      onClick={() => toggleService(svc)}>
                      {svc}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="demo-time">Preferred Time</label>
                <div className="demo-select-wrap">
                  <select id="demo-time" name="preferredTime" className="form-input demo-select"
                    value={demoData.preferredTime} onChange={handleDemoChange}>
                    <option value="">Select a time window...</option>
                    {PREFERRED_TIMES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <ChevronDown size={16} className="demo-select-icon" />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="demo-message">Anything else we should know? (optional)</label>
                <textarea id="demo-message" name="message" className="form-input"
                  placeholder="Tell us about your business and what you're looking for..."
                  value={demoData.message} onChange={handleDemoChange} />
              </div>

              {demoError && <p className="demo-error">{demoError}</p>}

              <button type="submit" className="btn btn-primary submit-btn" disabled={demoStatus === 'sending'}>
                {demoStatus === 'sending' ? 'Submitting...' : demoStatus === 'success' ? 'Request Received!' : 'Request a Demo'}
                {demoStatus !== 'sending' && demoStatus !== 'success' && <Video size={18} />}
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
};

export default Contact;
