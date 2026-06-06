const express = require('express');
const { authenticateToken, requireServiceAccess } = require('../middleware/auth');
const axios = require('axios');
const db = require('../db');
const router = express.Router();

// Service routing configuration
const serviceRoutes = {
  'logistics-service': {
    baseUrl: process.env.LOGISTICS_SERVICE_URL || 'http://localhost:3002',
    endpoints: ['/api/vehicles', '/api/drivers', '/api/routes', '/api/tracking'],
  },
};

const proxyMiddleware = (serviceConfig) => async (req, res, next) => {
  try {
    const targetUrl = `${serviceConfig.baseUrl}${req.originalUrl}`;

    const axiosConfig = {
      method: req.method,
      url: targetUrl,
      headers: {
        ...req.headers,
        'x-customer-id': req.customer?.customerId,
        'x-service-account-id': req.serviceSubscription?.service_account_id,
        'host': new URL(serviceConfig.baseUrl).host,
      },
      data: req.body,
      responseType: 'stream',
      timeout: 30000,
    };

    delete axiosConfig.headers['content-length'];

    const response = await axios(axiosConfig);

    Object.entries(response.headers).forEach(([key, value]) => res.set(key, value));
    response.data.pipe(res);

  } catch (error) {
    if (error.response) {
      res.status(error.response.status);
      Object.entries(error.response.headers).forEach(([key, value]) => res.set(key, value));
      error.response.data.pipe(res);
    } else {
      console.error('Proxy error:', error.message);
      res.status(502).json({ error: 'Service unavailable', message: 'The requested service is currently unavailable' });
    }
  }
};

// Dynamic service routing
router.use('/services/:serviceId/*', authenticateToken, requireServiceAccess, async (req, res, next) => {
  const serviceName = req.params[0];

  const serviceEntry = Object.entries(serviceRoutes).find(([, cfg]) =>
    cfg.endpoints.some(ep => serviceName.includes(ep))
  );

  if (!serviceEntry) {
    return res.status(404).json({ error: 'Endpoint not found', message: 'The requested endpoint does not exist' });
  }

  proxyMiddleware(serviceEntry[1])(req, res, next);
});

// Health check for a specific service
router.get('/services/:serviceId/health', authenticateToken, requireServiceAccess, async (req, res) => {
  const { serviceId } = req.params;
  let resolvedServiceName = null;

  try {
    const serviceResult = await db.query(`SELECT name FROM services WHERE id = $1`, [serviceId]);

    if (serviceResult.rows.length === 0) {
      return res.status(404).json({ error: 'Service not found' });
    }

    resolvedServiceName = serviceResult.rows[0].name;
    const serviceConfig = serviceRoutes[resolvedServiceName];

    if (!serviceConfig) {
      return res.status(503).json({ error: 'Service unavailable', message: 'The service is not configured' });
    }

    const healthResponse = await axios.get(`${serviceConfig.baseUrl}/health`, { timeout: 5000 });

    res.status(200).json({
      service: resolvedServiceName,
      status: 'healthy',
      timestamp: new Date().toISOString(),
      serviceHealth: healthResponse.data,
    });

  } catch (error) {
    console.error('Service health check error:', error.message);
    res.status(503).json({
      service: resolvedServiceName,
      status: 'unhealthy',
      message: 'Service is currently unavailable',
    });
  }
});

module.exports = router;
