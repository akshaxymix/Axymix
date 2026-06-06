const db = require('../db');
const emailService = require('../emails');

const createDemoRequest = async (req, res) => {
  const { name, email, phone, company, servicesInterested, preferredTime, message } = req.body;

  try {
    const result = await db.query(`
      INSERT INTO demo_requests (name, email, phone, company, services_interested, preferred_time, message)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [name, email, phone, company, JSON.stringify(servicesInterested || []), preferredTime, message]);

    const demo = result.rows[0];

    emailService.sendDemoRequestNotification(demo).catch(err =>
      console.error('Demo request email failed:', err.message)
    );

    res.status(201).json({ message: 'Demo request submitted. Our team will be in touch shortly.', id: demo.id });
  } catch (error) {
    console.error('Create demo request error:', error);
    res.status(500).json({ error: 'Failed to submit demo request' });
  }
};

const getDemoRequests = async (req, res) => {
  const { status, limit = 50, offset = 0 } = req.query;

  try {
    let query = `
      SELECT dr.*,
             c.first_name || ' ' || c.last_name AS assigned_to_name,
             COUNT(*) OVER() AS total_count
      FROM demo_requests dr
      LEFT JOIN customers c ON dr.assigned_to = c.id
      WHERE 1=1
    `;
    const params = [];
    let i = 1;

    if (status) {
      query += ` AND dr.status = $${i++}`;
      params.push(status);
    }

    query += ` ORDER BY dr.created_at DESC LIMIT $${i} OFFSET $${i + 1}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await db.query(query, params);

    res.json({
      demoRequests: result.rows,
      totalCount: result.rows[0]?.total_count || 0,
    });
  } catch (error) {
    console.error('Get demo requests error:', error);
    res.status(500).json({ error: 'Failed to fetch demo requests' });
  }
};

const getDemoRequest = async (req, res) => {
  const { id } = req.params;

  try {
    const result = await db.query(`
      SELECT dr.*, c.first_name || ' ' || c.last_name AS assigned_to_name
      FROM demo_requests dr
      LEFT JOIN customers c ON dr.assigned_to = c.id
      WHERE dr.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Demo request not found' });
    }

    res.json({ demoRequest: result.rows[0] });
  } catch (error) {
    console.error('Get demo request error:', error);
    res.status(500).json({ error: 'Failed to fetch demo request' });
  }
};

const updateDemoRequest = async (req, res) => {
  const { id } = req.params;
  const { status, notes, scheduledAt } = req.body;

  try {
    const fields = [];
    const values = [];
    let i = 1;

    if (status !== undefined) { fields.push(`status = $${i++}`); values.push(status); }
    if (notes !== undefined) { fields.push(`notes = $${i++}`); values.push(notes); }
    if (scheduledAt !== undefined) { fields.push(`scheduled_at = $${i++}`); values.push(scheduledAt || null); }

    if (fields.length === 0) return res.status(400).json({ error: 'No fields to update' });

    values.push(id);
    const result = await db.query(
      `UPDATE demo_requests SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${i} RETURNING *`,
      values
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Demo request not found' });

    res.json({ demoRequest: result.rows[0] });
  } catch (error) {
    console.error('Update demo request error:', error);
    res.status(500).json({ error: 'Failed to update demo request' });
  }
};

const assignDemoRequest = async (req, res) => {
  const { id } = req.params;
  const { staffId } = req.body;

  try {
    // Verify the staff member exists
    const staffCheck = await db.query(
      `SELECT c.id, c.first_name, c.last_name
       FROM axymix_staff s JOIN customers c ON s.customer_id = c.id
       WHERE s.customer_id = $1 AND s.is_active = true`,
      [staffId]
    );
    if (staffCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Staff member not found' });
    }

    const result = await db.query(`
      UPDATE demo_requests
      SET assigned_to = $1, status = 'assigned', updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `, [staffId, id]);

    if (result.rows.length === 0) return res.status(404).json({ error: 'Demo request not found' });

    const staff = staffCheck.rows[0];
    const demo = result.rows[0];

    emailService.sendDemoRequestAssigned(demo, staff).catch(err =>
      console.error('Demo assignment email failed:', err.message)
    );

    res.json({ demoRequest: demo });
  } catch (error) {
    console.error('Assign demo request error:', error);
    res.status(500).json({ error: 'Failed to assign demo request' });
  }
};

module.exports = {
  createDemoRequest,
  getDemoRequests,
  getDemoRequest,
  updateDemoRequest,
  assignDemoRequest,
};
