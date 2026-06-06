import { Users, Target, Zap } from 'lucide-react';
import './About.css';

const About = () => {
  return (
    <div className="about-page">
      <section className="about-hero">
        <div className="container">
          <h1>About Axymix</h1>
          <p>Pioneering UI and IT solutions for modern digital businesses</p>
        </div>
      </section>

      <section className="section about-content">
        <div className="container">
          <div className="about-grid">
            <div className="about-text">
              <h2>Our Story</h2>
              <p>
                Axymix was founded with a mission to empower businesses of all sizes with
                enterprise-grade UI and IT solutions. With over 15 years of experience in the technology industry,
                we've helped hundreds of companies navigate digital transformation and achieve their business goals.
              </p>
              <p>
                Our team of certified professionals brings deep expertise across networking, cloud infrastructure,
                security, and emerging technologies. We're committed to staying at the forefront of innovation
                to deliver cutting-edge solutions to our clients.
              </p>
            </div>
            <div className="about-stats">
              <div className="stat card">
                <h3>500+</h3>
                <p>Happy Clients</p>
              </div>
              <div className="stat card">
                <h3>150+</h3>
                <p>Projects Completed</p>
              </div>
              <div className="stat card">
                <h3>15+</h3>
                <p>Years Experience</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section values-section">
        <div className="container">
          <h2 className="section-title">Our Values</h2>
          <div className="values-grid">
            <div className="value-card card">
              <Zap className="value-icon" size={40} />
              <h3>Innovation</h3>
              <p>We constantly push boundaries and embrace emerging technologies to deliver next-generation solutions.</p>
            </div>
            <div className="value-card card">
              <Users className="value-icon" size={40} />
              <h3>Partnership</h3>
              <p>We build lasting relationships with our clients, becoming a trusted extension of their teams.</p>
            </div>
            <div className="value-card card">
              <Target className="value-icon" size={40} />
              <h3>Excellence</h3>
              <p>We maintain the highest standards in everything we do, from service delivery to customer support.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section team-section">
        <div className="container">
          <h2 className="section-title">Why Partner With Us?</h2>
          <div className="features-list">
            <div className="feature-item">
              <h4>Expert Team</h4>
              <p>Industry-certified professionals with decades of combined experience</p>
            </div>
            <div className="feature-item">
              <h4>24/7 Support</h4>
              <p>Round-the-clock technical support and monitoring for your peace of mind</p>
            </div>
            <div className="feature-item">
              <h4>Custom Solutions</h4>
              <p>Tailored IT solutions designed specifically for your business needs</p>
            </div>
            <div className="feature-item">
              <h4>Proven Track Record</h4>
              <p>Trusted by 500+ clients across diverse industries and sectors</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default About;
