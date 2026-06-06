import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, AlertCircle, CheckCircle } from 'lucide-react';
import apiService from '../services/apiService';
import './Login.css';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) return;

    setIsLoading(true);
    setMessage('');

    try {
      await apiService.forgotPassword(email);
      setIsSuccess(true);
      setMessage('If that email is registered you will receive a reset link shortly. Check your inbox.');
    } catch {
      setIsSuccess(true); // keep ambiguous — don't reveal whether email exists
      setMessage('If that email is registered you will receive a reset link shortly. Check your inbox.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <h1>Reset your password</h1>
            <p>Enter your account email and we'll send you a reset link.</p>
          </div>

          {message && (
            <div className={`message ${isSuccess ? 'message-success' : 'message-error'}`}>
              {isSuccess ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
              <span>{message}</span>
            </div>
          )}

          {!isSuccess && (
            <form onSubmit={handleSubmit} className="login-form">
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <div className="input-wrapper">
                  <Mail size={18} className="input-icon" />
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    required
                    autoFocus
                  />
                </div>
              </div>

              <div className="button-wrapper">
                <button type="submit" className="login-btn" disabled={isLoading}>
                  {isLoading ? 'Sending…' : 'Send reset link'}
                </button>
              </div>
            </form>
          )}

          <div className="login-footer">
            <Link to="/login">Back to sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
