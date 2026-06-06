import { useEffect, useState } from 'react';
import { CheckCircle, Users, Award, Clock } from 'lucide-react';
import './Features.css';

const counters = [
  { icon: Users, target: 500, suffix: '+', label: 'Happy Clients' },
  { icon: Award, target: 150, suffix: '+', label: 'Projects Completed' },
  { icon: Clock, target: 15, suffix: '+', label: 'Years Experience' },
];

const features = [
  '24/7 Technical Support & Monitoring',
  'Enterprise-Grade Security Solutions',
  'Scalable Cloud Infrastructure',
  'Expert Team with Industry Certifications',
  'Customized Solutions for Your Business',
  'Fast Response Time & SLAs Guaranteed',
];

const Features = () => {
  const [counts, setCounts] = useState(counters.map(() => 0));

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          counters.forEach((counter, index) => {
            let start = 0;
            const end = counter.target;
            const duration = 2000;
            const increment = end / (duration / 16);

            const timer = setInterval(() => {
              start += increment;
              if (start >= end) {
                setCounts((prev) => {
                  const newCounts = [...prev];
                  newCounts[index] = end;
                  return newCounts;
                });
                clearInterval(timer);
              } else {
                setCounts((prev) => {
                  const newCounts = [...prev];
                  newCounts[index] = Math.floor(start);
                  return newCounts;
                });
              }
            }, 16);
          });
          observer.disconnect();
        }
      },
      { threshold: 0.5 }
    );

    const element = document.querySelector('.features-stats');
    if (element) observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <section className="section features-section">
      <div className="container">
        <div className="features-content">
          <div className="features-text">
            <h2 className="features-title">
              Why Choose <span className="text-gradient">Axymix?</span>
            </h2>
            <p className="features-description">
              We deliver exceptional IT solutions backed by years of expertise and a commitment to excellence.
            </p>
            <ul className="features-list">
              {features.map((feature, index) => (
                <li key={index}>
                  <CheckCircle className="check-icon" size={20} />
                  {feature}
                </li>
              ))}
            </ul>
          </div>
          <div className="features-stats">
            {counters.map((counter, index) => (
              <div className="stat-card card" key={index}>
                <counter.icon className="stat-icon" size={40} />
                <div className="stat-number">
                  {counts[index]}{counter.suffix}
                </div>
                <div className="stat-label">{counter.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default Features;
