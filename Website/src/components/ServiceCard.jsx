import { useState } from 'react';
import { Check } from 'lucide-react';
import { formatFeatures } from '../utils/formatFeatures';
import './ServiceCard.css';

const ServiceCard = ({ service, plans = [], isSelected, selectedPlanId, onSelect }) => {
  const [showPlans, setShowPlans] = useState(false);

  const handlePlanClick = (planId) => {
    onSelect(selectedPlanId === planId ? null : planId);
  };

  return (
    <div className={`service-card ${isSelected ? 'selected' : ''} ${showPlans ? 'expanded' : ''}`}>
      <div className="service-header" onClick={() => setShowPlans((prev) => !prev)}>
        <div className="service-info">
          <h3>{service.display_name}</h3>
          <p>{service.description}</p>
        </div>
        <div className="service-selection">
          {isSelected ? <Check size={24} /> : <div className="checkbox" />}
        </div>
      </div>

      {showPlans && (
        <div className="service-plans">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`plan-option ${selectedPlanId === plan.id ? 'selected' : ''} ${plan.is_popular ? 'popular' : ''}`}
              onClick={() => handlePlanClick(plan.id)}
            >
              {plan.is_popular && <div className="popular-badge">Popular</div>}
              <div className="plan-header">
                <h4>{plan.name}</h4>
                <div className="plan-price">
                  <span className="price">${Number(plan.price).toFixed(2)}</span>
                  <span className="period">/{plan.billing_cycle}</span>
                </div>
              </div>
              <ul className="plan-features">
                {formatFeatures(plan.features).map((feature) => (
                  <li key={feature}>
                    <Check size={16} />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ServiceCard;
