const jwt = require('jsonwebtoken');
const config = require('../config');

const authenticateDriver = (req, res, next) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Driver token required' });
  }
  const token = auth.slice(7);
  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    if (decoded.role !== 'driver') {
      return res.status(403).json({ error: 'Driver access only' });
    }
    req.driver = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired driver token' });
  }
};

module.exports = { authenticateDriver };
