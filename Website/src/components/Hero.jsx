import { Link } from 'react-router-dom';
import { ArrowRight, Shield, Cloud, Cpu } from 'lucide-react';
import './Hero.css';

const Hero = () => {
  return (
    <section className="hero gradient-bg">
      <div className="hero-bg-elements">
        <div className="floating-icon icon-1 animate-float">
          <Shield size={32} />
        </div>
        <div className="floating-icon icon-2 animate-float" style={{ animationDelay: '1s' }}>
          <Cloud size={32} />
        </div>
        <div className="floating-icon icon-3 animate-float" style={{ animationDelay: '2s' }}>
          <Cpu size={32} />
        </div>
      </div>

      <div className="container hero-content">
        <h1 className="hero-title">
          Transforming Ideas Into{' '}
          <span className="text-gradient">Digital Excellence</span>
        </h1>
        <p className="hero-subtitle">
          Enterprise-grade IT solutions for networking, cloud, security, and emerging technologies.
          We empower businesses to thrive in the digital age.
        </p>
        <div className="hero-buttons">
          <Link to="/services" className="btn btn-primary">
            Explore Services <ArrowRight size={18} />
          </Link>
          <Link to="/contact" className="btn btn-secondary">
            Get Free Consultation
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Hero;
