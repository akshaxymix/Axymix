import { Link } from 'react-router-dom';

const NotFound = () => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '16px', textAlign: 'center', padding: '40px 20px' }}>
    <h1 style={{ fontSize: '72px', fontWeight: 800, color: '#4f46e5', margin: 0, lineHeight: 1 }}>404</h1>
    <h2 style={{ fontSize: '24px', fontWeight: 600, color: '#111827', margin: 0 }}>Page not found</h2>
    <p style={{ color: '#6b7280', maxWidth: '400px', margin: 0 }}>
      The page you're looking for doesn't exist or has been moved.
    </p>
    <Link to="/" style={{ marginTop: '8px', padding: '10px 24px', background: '#4f46e5', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>
      Back to home
    </Link>
  </div>
);

export default NotFound;
