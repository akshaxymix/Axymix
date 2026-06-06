import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User, Mail, Phone, Building, Eye, EyeOff, AlertCircle, Lock,
  CheckCircle, ArrowLeft, ArrowRight, Check
} from 'lucide-react';
import apiService from '../services/apiService';
import { checkPasswordStrength, STRENGTH_LABELS } from '../utils/passwordStrength';
import ServiceCard from '../components/ServiceCard';
import './Register.css';

const Register = () => {
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    // Step 1: Account
    email: '',
    password: '',
    confirmPassword: '',
    
    // Step 2: Personal
    firstName: '',
    lastName: '',
    phone: '',
    companyName: '',
    
    // Step 3: Services
    selectedServices: []
  });
  
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordStrength, setPasswordStrength] = useState({ score: 0, feedback: [] });
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');
  const [availableServices, setAvailableServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(true);

  const navigate = useNavigate();
  const totalSteps = 3;

  // Load available services on component mount
  useEffect(() => {
    loadServices();
  }, []);

  const loadServices = async () => {
    try {
      const response = await apiService.getServices();
      setAvailableServices(response.services || []);
    } catch (error) {
      console.error('Failed to load services:', error);
      setMessage('Failed to load available services');
      setMessageType('error');
    } finally {
      setLoadingServices(false);
    }
  };

  // Validate current step
  const validateStep = () => {
    const newErrors = {};

    switch (currentStep) {
      case 1:
        if (!formData.email) {
          newErrors.email = 'Email is required';
        } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
          newErrors.email = 'Email is invalid';
        }

        if (!formData.password) {
          newErrors.password = 'Password is required';
        } else if (formData.password.length < 8) {
          newErrors.password = 'Password must be at least 8 characters';
        }

        if (!formData.confirmPassword) {
          newErrors.confirmPassword = 'Please confirm your password';
        } else if (formData.password !== formData.confirmPassword) {
          newErrors.confirmPassword = 'Passwords do not match';
        }
        break;

      case 2:
        if (!formData.firstName.trim()) {
          newErrors.firstName = 'First name is required';
        }

        if (!formData.lastName.trim()) {
          newErrors.lastName = 'Last name is required';
        }

        if (formData.phone && !/^\+?[\d\s\-\(\)]+$/.test(formData.phone)) {
          newErrors.phone = 'Phone number is invalid';
        }
        break;

      case 3:
        if (formData.selectedServices.length === 0) {
          newErrors.services = 'Please select at least one service';
        } else if (formData.selectedServices.some(s => !s.planId)) {
          newErrors.services = 'Please select a plan for each chosen service';
        }
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === 'password') setPasswordStrength(checkPasswordStrength(value));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
  };

  // Handle service selection
  const toggleService = (serviceId, planId) => {
    setFormData(prev => {
      const existingIndex = prev.selectedServices.findIndex(s => s.serviceId === serviceId);

      if (planId === null) {
        // Explicit deselect
        return {
          ...prev,
          selectedServices: prev.selectedServices.filter(s => s.serviceId !== serviceId)
        };
      } else if (existingIndex > -1) {
        // Switch plan — update in place
        const updated = [...prev.selectedServices];
        updated[existingIndex] = { serviceId, planId };
        return { ...prev, selectedServices: updated };
      } else {
        // New selection
        return {
          ...prev,
          selectedServices: [...prev.selectedServices, { serviceId, planId }]
        };
      }
    });

    // Clear service error
    if (errors.services) {
      setErrors(prev => ({ ...prev, services: '' }));
    }
  };

  // Navigation functions
  const nextStep = () => {
    if (validateStep()) {
      if (currentStep < totalSteps) {
        setCurrentStep(currentStep + 1);
      }
    }
  };

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      setErrors({});
    }
  };

  // Handle form submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateStep()) {
      return;
    }

    setIsLoading(true);
    setMessage('');
    setMessageType('');

    try {
      const response = await apiService.register({
        email: formData.email,
        password: formData.password,
        firstName: formData.firstName,
        lastName: formData.lastName,
        phone: formData.phone,
        companyName: formData.companyName,
        selectedServices: formData.selectedServices
      });
      
      setMessage(`Registration successful! Your account number is ${response.customer.customerAccountNumber}. Redirecting to dashboard...`);
      setMessageType('success');
      
      // Redirect to dashboard after successful registration
      setTimeout(() => {
        navigate('/dashboard', { replace: true });
      }, 3000);
      
    } catch (error) {
      console.error('Registration error:', error);
      setMessage(error.message || 'Registration failed. Please try again.');
      setMessageType('error');
    } finally {
      setIsLoading(false);
    }
  };

  // Render step content
  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="step-content">
            <h2>Create Your Account</h2>
            <p>Start with your email and password</p>
            
            <div className="form-group">
              <label htmlFor="email">Email Address</label>
              <div className="input-wrapper">
                <Mail className="input-icon" size={20} />
                <input
                  type="email"
                  id="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="Enter your email"
                  className={errors.email ? 'error' : ''}
                  disabled={isLoading}
                />
              </div>
              {errors.email && <span className="error-message">{errors.email}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="password">Password</label>
              <div className="input-wrapper">
                <Lock className="input-icon" size={20} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="Create a strong password"
                  className={errors.password ? 'error' : ''}
                  disabled={isLoading}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  disabled={isLoading}
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {errors.password && <span className="error-message">{errors.password}</span>}
              {formData.password && (
                <div className="password-strength">
                  <div className="strength-header">
                    <span className="strength-label">Password Strength:</span>
                    <div className="strength-indicator">
                      <div className={`strength-bar strength-${passwordStrength.score}`}></div>
                    </div>
                    <span className={`strength-text strength-${passwordStrength.score}`}>
                      {STRENGTH_LABELS[Math.min(passwordStrength.score, STRENGTH_LABELS.length - 1)]}
                    </span>
                  </div>
                  {passwordStrength.feedback.length > 0 && (
                    <div className="strength-feedback">
                      <span className="feedback-title">To make your password stronger:</span>
                      <ul className="feedback-list">
                        {passwordStrength.feedback.map((item, index) => (
                          <li key={index}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="confirmPassword">Confirm Password</label>
              <div className="input-wrapper">
                <Lock className="input-icon" size={20} />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  id="confirmPassword"
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  placeholder="Confirm your password"
                  className={errors.confirmPassword ? 'error' : ''}
                  disabled={isLoading}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  disabled={isLoading}
                >
                  {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              {errors.confirmPassword && <span className="error-message">{errors.confirmPassword}</span>}
            </div>
          </div>
        );

      case 2:
        return (
          <div className="step-content">
            <h2>Tell Us About Yourself</h2>
            <p>Help us personalize your experience</p>
            
            <div className="form-row">
              <div className="form-group">
                <label htmlFor="firstName">First Name</label>
                <div className="input-wrapper">
                  <User className="input-icon" size={20} />
                  <input
                    type="text"
                    id="firstName"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleChange}
                    placeholder="Enter your first name"
                    className={errors.firstName ? 'error' : ''}
                    disabled={isLoading}
                  />
                </div>
                {errors.firstName && <span className="error-message">{errors.firstName}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="lastName">Last Name</label>
                <div className="input-wrapper">
                  <User className="input-icon" size={20} />
                  <input
                    type="text"
                    id="lastName"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleChange}
                    placeholder="Enter your last name"
                    className={errors.lastName ? 'error' : ''}
                    disabled={isLoading}
                  />
                </div>
                {errors.lastName && <span className="error-message">{errors.lastName}</span>}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="phone">Phone Number (Optional)</label>
              <div className="input-wrapper">
                <Phone className="input-icon" size={20} />
                <input
                  type="tel"
                  id="phone"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="+1 (555) 123-4567"
                  className={errors.phone ? 'error' : ''}
                  disabled={isLoading}
                />
              </div>
              {errors.phone && <span className="error-message">{errors.phone}</span>}
            </div>

            <div className="form-group">
              <label htmlFor="companyName">Company Name (Optional)</label>
              <div className="input-wrapper">
                <Building className="input-icon" size={20} />
                <input
                  type="text"
                  id="companyName"
                  name="companyName"
                  value={formData.companyName}
                  onChange={handleChange}
                  placeholder="Enter your company name"
                  disabled={isLoading}
                />
              </div>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="step-content">
            <h2>Choose Your Services</h2>
            <p>Select the services that fit your needs</p>
            
            {loadingServices ? (
              <div className="loading-services">
                <div className="spinner"></div>
                <p>Loading available services...</p>
              </div>
            ) : (
              <div className="services-selection">
                {availableServices.map(service => (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    plans={service.plans || []}
                    isSelected={formData.selectedServices.some(s => s.serviceId === service.id)}
                    selectedPlanId={formData.selectedServices.find(s => s.serviceId === service.id)?.planId ?? null}
                    onSelect={(planId) => toggleService(service.id, planId)}
                  />
                ))}
              </div>
            )}
            
            {errors.services && <span className="error-message">{errors.services}</span>}
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="register-page">
      <div className={`register-container${currentStep === 3 ? ' step-services' : ''}`}>
        <div className="register-card">
          {/* Progress Bar */}
          <div className="progress-bar">
            {[...Array(totalSteps)].map((_, index) => (
              <div
                key={index}
                className={`progress-step ${index + 1 <= currentStep ? 'active' : ''}`}
              >
                <div className="step-number">
                  {index + 1 < currentStep ? <Check size={16} /> : index + 1}
                </div>
                <div className="step-label">
                  {index === 0 && 'Account'}
                  {index === 1 && 'Personal'}
                  {index === 2 && 'Services'}
                </div>
              </div>
            ))}
          </div>

          {/* Message Display */}
          {message && (
            <div className={`message message-${messageType}`}>
              {messageType === 'success' ? (
                <CheckCircle size={20} />
              ) : (
                <AlertCircle size={20} />
              )}
              <span>{message}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="register-form">
            {renderStep()}

            {/* Navigation Buttons */}
            <div className="form-navigation">
              {currentStep > 1 && (
                <button
                  type="button"
                  className="nav-btn prev-btn"
                  onClick={prevStep}
                  disabled={isLoading}
                >
                  <ArrowLeft size={16} />
                  Previous
                </button>
              )}

              {currentStep < totalSteps ? (
                <button
                  type="button"
                  className="nav-btn next-btn"
                  onClick={nextStep}
                  disabled={isLoading}
                >
                  Next
                  <ArrowRight size={16} />
                </button>
              ) : (
                <button
                  type="submit"
                  className="nav-btn submit-btn"
                  disabled={isLoading || loadingServices}
                >
                  {isLoading ? (
                    <div className="spinner"></div>
                  ) : (
                    'Create Account'
                  )}
                </button>
              )}
            </div>
          </form>

          {/* Sign In Link */}
          <div className="signin-link">
            <span>Already have an account?</span>
            <Link to="/login">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Register;
