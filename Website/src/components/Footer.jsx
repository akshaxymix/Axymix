import { Link } from 'react-router-dom';
import { Share2, Send, ArrowUpRight, Mail } from 'lucide-react';
import './Footer.css';
import BrandLogo from './BrandLogo';

const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="footer-content">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-col">
              <div className="footer-logo">
                <BrandLogo className="logo-icon" />
                <span>Axymix</span>
              </div>
              <p>Transforming businesses through innovative IT solutions and emerging technologies.</p>
              <div className="social-links">
                <a href="#" className="social-link" title="Share">
                  <Share2 size={20} />
                </a>
                <a href="#" className="social-link" title="Send">
                  <Send size={20} />
                </a>
                <a href="#" className="social-link" title="Arrow">
                  <ArrowUpRight size={20} />
                </a>
                <a href="#" className="social-link" title="Email">
                  <Mail size={20} />
                </a>
              </div>
            </div>

            <div className="footer-col">
              <h4>Quick Links</h4>
              <ul>
                <li><Link to="/">Home</Link></li>
                <li><Link to="/services">Services</Link></li>
                <li><Link to="/about">About Us</Link></li>
                <li><Link to="/contact">Contact</Link></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Services</h4>
              <ul>
                <li><a href="#services">Networking & Infrastructure</a></li>
                <li><a href="#services">Server & Enterprise</a></li>
                <li><a href="#services">Databases & Cloud</a></li>
                <li><a href="#services">Security & Enterprise</a></li>
                <li><a href="#services">Emerging Tech</a></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Contact</h4>
              <ul>
                <li><a href="mailto:contact@axymix.com">contact@axymix.com</a></li>
                <li><a href="tel:+15551234567">+1 (555) 123-4567</a></li>
                <li>123 Tech Avenue<br />Silicon Valley, CA 94025</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container">
          <p>&copy; {currentYear} Axymix. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
