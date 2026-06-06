import { 
  Network, Server, Database, Shield, Package, Sparkles,
  ArrowRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import './Services.css';

const services = [
  {
    icon: Network,
    title: 'Networking & Infrastructure',
    description: 'Complete networking solutions including cabling, router management, and IP addressing for enterprise-scale operations.',
    items: ['Networking Solutions', 'Cabling & Infrastructure', 'Router & Switch Management', 'IP Addressing']
  },
  {
    icon: Server,
    title: 'Server & Enterprise',
    description: 'Robust server solutions with mail servers, DNS management, Active Directory, and FTP/NAS/SAN solutions.',
    items: ['Mail Servers', 'DNS Management', 'Active Directory', 'FTP/NAS/SAN Solutions']
  },
  {
    icon: Database,
    title: 'Databases & Cloud',
    description: 'Scalable database management and cloud solutions for modern enterprise requirements.',
    items: ['Database Management', 'Cloud Enterprise Solutions', 'Cloud Migration']
  },
  {
    icon: Shield,
    title: 'Security & Enterprise',
    description: 'Comprehensive security solutions including AI-powered video surveillance and access control systems.',
    items: ['Enterprise Security', 'AI Video Surveillance', 'Access Control']
  },
  {
    icon: Package,
    title: 'Products & Reseller',
    description: 'Authorized reseller for leading brands including Unify, SonicWall, Fortinet, Cisco, and enterprise software.',
    items: ['Unified Communications', 'Firewalls (SonicWall, Fortinet)', 'Networking (Cisco, Netgear)', 'Software Solutions']
  },
  {
    icon: Sparkles,
    title: 'Emerging Tech',
    description: 'Cutting-edge solutions including AI services, IoT, 3D printing, and cryptocurrency integration.',
    items: ['AI Services', 'Raspberry Pi + AI Solutions', '3D Printing', 'Cryptocurrency Solutions']
  }
];

const Services = () => {
  return (
    <section className="section services-section" id="services">
      <div className="container">
        <h2 className="section-title">Our Services</h2>
        <div className="services-grid">
          {services.map((service, index) => (
            <div className="service-card card" key={index}>
              <div className="service-icon">
                <service.icon size={32} />
              </div>
              <h3 className="service-title">{service.title}</h3>
              <p className="service-description">{service.description}</p>
              <ul className="service-items">
                {service.items.map((item, i) => (
                  <li key={i}>
                    <ArrowRight size={14} className="item-arrow" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="services-cta">
          <Link to="/services" className="btn btn-primary">
            View All Services <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Services;
