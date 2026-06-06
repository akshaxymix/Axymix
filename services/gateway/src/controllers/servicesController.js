const db = require('../db');
const { getCache, setCache } = require('../utils/redis');

const SERVICES_CACHE_KEY = 'cache:services';
const SERVICES_CACHE_TTL = 300; // 5 minutes

const getServices = async (_req, res) => {
  try {
    const cached = await getCache(SERVICES_CACHE_KEY);
    if (cached) return res.status(200).json({ services: cached });

    const [servicesResult, plansResult] = await Promise.all([
      db.query(`
        SELECT id, name, display_name, description, type, status
        FROM services WHERE status = 'active' ORDER BY display_name
      `),
      db.query(`
        SELECT id, service_id, name, description, price, billing_cycle, features, is_popular
        FROM service_plans WHERE status = 'active' ORDER BY price ASC
      `),
    ]);

    const services = servicesResult.rows.map((service) => ({
      ...service,
      plans: plansResult.rows.filter((plan) => plan.service_id === service.id),
    }));

    setCache(SERVICES_CACHE_KEY, services, SERVICES_CACHE_TTL).catch(() => {});

    res.status(200).json({ services });
  } catch (error) {
    console.error('getServices error:', error.message);
    res.status(500).json({ error: 'Failed to fetch services' });
  }
};

const getServiceById = async (req, res) => {
  const { serviceId } = req.params;
  try {
    const serviceResult = await db.query(
      `SELECT id, name, display_name, description, type, status
       FROM services WHERE id = $1 AND status = 'active'`,
      [serviceId]
    );

    if (serviceResult.rows.length === 0) {
      return res.status(404).json({ error: 'Service not found' });
    }

    const plansResult = await db.query(
      `SELECT id, name, description, price, billing_cycle, features, is_popular
       FROM service_plans WHERE service_id = $1 AND status = 'active'
       ORDER BY price ASC`,
      [serviceId]
    );

    res.status(200).json({
      service: { ...serviceResult.rows[0], plans: plansResult.rows },
    });
  } catch (error) {
    console.error('getServiceById error:', error.message);
    res.status(500).json({ error: 'Failed to fetch service' });
  }
};

const getServicePlans = async (req, res) => {
  const { serviceId } = req.params;
  try {
    const serviceResult = await db.query(
      `SELECT id, display_name FROM services WHERE id = $1 AND status = 'active'`,
      [serviceId]
    );

    if (serviceResult.rows.length === 0) {
      return res.status(404).json({ error: 'Service not found' });
    }

    const plansResult = await db.query(
      `SELECT id, name, description, price, billing_cycle, features, is_popular
       FROM service_plans WHERE service_id = $1 AND status = 'active'
       ORDER BY price ASC`,
      [serviceId]
    );

    res.status(200).json({
      serviceId,
      serviceName: serviceResult.rows[0].display_name,
      plans: plansResult.rows,
    });
  } catch (error) {
    console.error('getServicePlans error:', error.message);
    res.status(500).json({ error: 'Failed to fetch plans' });
  }
};

module.exports = { getServices, getServiceById, getServicePlans };
