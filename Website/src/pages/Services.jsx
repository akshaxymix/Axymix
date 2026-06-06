import { useState } from 'react';
import {
  Network, Server, Database, Shield, Package, Sparkles,
  ChevronDown
} from 'lucide-react';
import './Services.css';

const servicesData = [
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
    items: ['Unified Communications (Unify)', 'Firewalls (SonicWall, Fortinet)', 'Networking (Cisco, Netgear)', 'Software Solutions']
  },
  {
    icon: Sparkles,
    title: 'Emerging Tech',
    description: 'Cutting-edge solutions including AI services, IoT, 3D printing, and cryptocurrency integration.',
    items: ['AI Services', 'Raspberry Pi + AI Solutions', '3D Printing', 'Cryptocurrency Solutions']
  }
];

const ServicesPage = () => {
  const [expandedIndex, setExpandedIndex] = useState(null);

  return (
    <div className="services-page">
      <section className="services-hero">
        <div className="container">
          <h1>Our Services</h1>
          <p>Comprehensive IT solutions tailored to your business needs</p>
        </div>
      </section>

      <section className="section services-detailed">
        <div className="container">
          <div className="services-list">
            {servicesData.map((service, index) => (
              <div key={index} className="service-item card">
                <div className="service-header" onClick={() => setExpandedIndex(expandedIndex === index ? null : index)}>
                  <div className="service-header-left">
                    <div className="service-icon">
                      <service.icon size={32} />
                    </div>
                    <div>
                      <h3>{service.title}</h3>
                      <p>{service.description}</p>
                    </div>
                  </div>
                  <ChevronDown className={`chevron ${expandedIndex === index ? 'expanded' : ''}`} size={24} />
                </div>
                {expandedIndex === index && (
                  <div className="service-details">
                    <ul>
                      {service.items.map((item, i) => (
                        <li key={i}>✓ {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default ServicesPage;
