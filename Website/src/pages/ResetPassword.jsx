import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, AlertCircle, CheckCircle } from 'lucide-react';
import apiService from '../services/apiService';
import { checkPasswordStrength, STRENGTH_LABELS } from '../utils/passwordStrength';
import './Login.css';

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [strength, setStrength] = useState({ score: 0, feedback: [] });

  useEffect(() => {
    if (!token) {
      setIsError(true);
      setMessage('Invalid reset link. Please request a new one.');
    }
  }, [token]);

  const handlePasswordChange = (e) => {
    setNewPassword(e.target.value);
    setStrength(checkPasswordStrength(e.target.value));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setIsError(false);

    if (newPassword !== confirmPassword) {
      setIsError(true);
      setMessage('Passwords do not match.');
      return;
    }
    if (strength.score < 2) {
      setIsError(true);
      setMessage('Please choose a stronger password.');
      return;
    }

    setIsLoading(true);
    try {
      await apiService.resetPassword(token, newPassword);
      setIsSuccess(true);
      setMessage('Password reset successfully. Redirecting to sign in…');
      setTimeout(() => navigate('/login', { state: { message: 'Password updated. Please sign in.' } }), 2500);
    } catch (err) {
      setIsError(true);
      setMessage(err.message || 'Reset failed. The link may have expired — please request a new one.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-card">
          <div className="login-header">
            <h1>Set new password</h1>
            <p>Choose a strong password for your Axymix account.</p>
          </div>

          {message && (
            <div className={`message ${isError ? 'message-error' : 'message-success'}`}>
              {isError ? <AlertCircle size={16} /> : <CheckCircle size={16} />}
              <span>{message}</span>
            </div>
          )}

          {!isSuccess && token && (
            <form onSubmit={handleSubmit} className="login-form">
              <div className="form-group">
                <label htmlFor="newPassword">New password</label>
                <div className="input-wrapper">
                  <Lock size={18} className="input-icon" />
                  <input
                    id="newPassword"
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={handlePasswordChange}
                    placeholder="At least 8 characters"
                    required
                    autoFocus
                  />
                  <button type="button" className="password-toggle" onClick={() => setShowPassword(p => !p)}>
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {newPassword && (
                  <div className="password-strength">
                    <div className="strength-header">
                      <span className="strength-label">Password Strength:</span>
                      <div className="strength-indicator">
                        <div className={`strength-bar strength-${strength.score}`} />
                      </div>
                      <span className={`strength-text strength-${strength.score}`}>
                        {STRENGTH_LABELS[Math.min(strength.score, STRENGTH_LABELS.length - 1)]}
                      </span>
                    </div>
                    {strength.feedback.length > 0 && (
                      <div className="strength-feedback">
                        <span className="feedback-title">To make your password stronger:</span>
                        <ul className="feedback-list">
                          {strength.feedback.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="confirmPassword">Confirm password</label>
                <div className="input-wrapper">
                  <Lock size={18} className="input-icon" />
                  <input
                    id="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    required
                  />
                </div>
              </div>

              <div className="button-wrapper">
                <button type="submit" className="login-btn" disabled={isLoading || !token}>
                  {isLoading ? 'Resetting…' : 'Reset password'}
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

export default ResetPassword;
