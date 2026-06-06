const db = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const emailService = require('../emails');

// Create lead from customer registration
const createLead = async (req, res) => {
  const {
    companyName,
    contactName,
    contactEmail,
    contactPhone,
    fleetSize,
    currentChallenges
  } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if lead already exists
    const existingLead = await client.query(
      'SELECT id FROM leads WHERE contact_email = $1',
      [contactEmail]
    );

    if (existingLead.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Lead already exists',
        message: 'A lead with this email has already been submitted',
        service: 'gateway'
      });
    }

    // Create lead
    const result = await client.query(`
      INSERT INTO leads (
        company_name, contact_name, contact_email, contact_phone,
        fleet_size, current_challenges, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'new')
      RETURNING *
    `, [companyName, contactName, contactEmail, contactPhone, fleetSize, currentChallenges]);

    await client.query('COMMIT');

    const lead = result.rows[0];

    // Send notification to Axymix team
    emailService.sendLeadNotification(lead).catch(err => console.error('Lead notification email failed:', err.message));

    res.status(201).json({
      message: 'Lead created successfully. Our team will contact you soon.',
      lead: {
        id: lead.id,
        companyName: lead.company_name,
        contactName: lead.contact_name,
        status: lead.status,
        createdAt: lead.created_at
      }
    });

  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Lead already exists', message: 'A lead with this email has already been submitted' });
    }
    console.error('Create lead error:', error);
    res.status(500).json({ error: 'Failed to create lead', message: 'An error occurred while creating lead' });
  } finally {
    client.release();
  }
};

// Get all leads (admin only)
const getLeads = async (req, res) => {
  const { status, assignedTo, limit = 50, offset = 0 } = req.query;

  try {
    let query = `
      SELECT l.*, 
             COUNT(*) OVER() as total_count
      FROM leads l
      WHERE 1=1
    `;
    
    const params = [];
    let paramIndex = 1;

    if (status) {
      query += ` AND l.status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    if (assignedTo) {
      query += ` AND l.assigned_to = $${paramIndex}`;
      params.push(assignedTo);
      paramIndex++;
    }

    query += ` ORDER BY l.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(limit, offset);

    const result = await db.query(query, params);

    res.status(200).json({
      leads: result.rows,
      totalCount: result.rows[0]?.total_count || 0,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

  } catch (error) {
    console.error('Get leads error:', error);
    res.status(500).json({
      error: 'Failed to fetch leads',
      message: 'An error occurred while fetching leads',
      service: 'gateway'
    });
  }
};

// Get specific lead (admin only)
const getLead = async (req, res) => {
  const { leadId } = req.params;

  try {
    const result = await db.query(`
      SELECT l.*
      FROM leads l
      WHERE l.id = $1
    `, [leadId]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Lead not found',
        message: 'The requested lead does not exist',
        service: 'gateway'
      });
    }

    res.status(200).json({
      lead: result.rows[0]
    });

  } catch (error) {
    console.error('Get lead error:', error);
    res.status(500).json({
      error: 'Failed to fetch lead',
      message: 'An error occurred while fetching lead',
      service: 'gateway'
    });
  }
};

// Update lead (admin only)
const updateLead = async (req, res) => {
  const { leadId } = req.params;
  const updates = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if lead exists
    const existingLead = await client.query(
      'SELECT id FROM leads WHERE id = $1',
      [leadId]
    );

    if (existingLead.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Lead not found',
        message: 'The requested lead does not exist',
        service: 'gateway'
      });
    }

    // Build dynamic update query
    const updateFields = [];
    const updateValues = [];
    let paramIndex = 1;

    Object.keys(updates).forEach(key => {
      if (updates[key] !== undefined && key !== 'id') {
        const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
        updateFields.push(`${dbKey} = $${paramIndex}`);
        updateValues.push(updates[key]);
        paramIndex++;
      }
    });

    if (updateFields.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'No valid fields to update',
        message: 'Please provide at least one field to update',
        service: 'gateway'
      });
    }

    updateValues.push(leadId);

    const updateQuery = `
      UPDATE leads 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $${paramIndex}
      RETURNING *
    `;

    const result = await client.query(updateQuery, updateValues);

    await client.query('COMMIT');

    const updatedLead = result.rows[0];

    res.status(200).json({
      message: 'Lead updated successfully',
      lead: updatedLead
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Update lead error:', error);
    res.status(500).json({
      error: 'Failed to update lead',
      message: 'An error occurred while updating lead',
      service: 'gateway'
    });
  } finally {
    client.release();
  }
};

// Assign lead to staff member (admin only)
const assignLead = async (req, res) => {
  const { leadId } = req.params;
  const { assignedTo } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if lead exists
    const existingLead = await client.query(
      'SELECT id, company_name, contact_name, contact_email FROM leads WHERE id = $1',
      [leadId]
    );

    if (existingLead.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Lead not found',
        message: 'The requested lead does not exist',
        service: 'gateway'
      });
    }

    // Update lead assignment
    const result = await client.query(`
      UPDATE leads 
      SET assigned_to = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `, [assignedTo, leadId]);

    await client.query('COMMIT');

    const lead = result.rows[0];

    // Send assignment notification
    emailService.sendAssignmentNotification(lead, `${assignedTo}@axymix.com`).catch(err => console.error('Assignment notification email failed:', err.message));

    res.status(200).json({
      message: 'Lead assigned successfully',
      lead
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Assign lead error:', error);
    res.status(500).json({
      error: 'Failed to assign lead',
      message: 'An error occurred while assigning lead',
      service: 'gateway'
    });
  } finally {
    client.release();
  }
};

// Propose plan to lead (admin only)
const proposePlan = async (req, res) => {
  const { leadId } = req.params;
  const { proposedPlan, proposedPrice, notes } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if lead exists
    const existingLead = await client.query(
      'SELECT id, company_name, contact_name, contact_email FROM leads WHERE id = $1',
      [leadId]
    );

    if (existingLead.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Lead not found',
        message: 'The requested lead does not exist',
        service: 'gateway'
      });
    }

    // Update lead with proposal
    const result = await client.query(`
      UPDATE leads 
      SET proposed_plan = $1, proposed_price = $2, notes = $3, 
          status = 'proposed', updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
    `, [proposedPlan, proposedPrice, notes, leadId]);

    await client.query('COMMIT');

    const lead = result.rows[0];

    // Send proposal email
    emailService.sendProposalEmail(lead).catch(err => console.error('Proposal email failed:', err.message));

    res.status(200).json({
      message: 'Plan proposal sent successfully',
      lead
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Propose plan error:', error);
    res.status(500).json({
      error: 'Failed to propose plan',
      message: 'An error occurred while proposing plan',
      service: 'gateway'
    });
  } finally {
    client.release();
  }
};

// Activate customer from lead (admin only)
const activateCustomer = async (req, res) => {
  const { leadId } = req.params;
  const {
    customerEmail,
    customerPassword,
    customerFirstName,
    customerLastName,
    customerPhone,
    selectedServices
  } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if lead exists and is proposed
    const existingLead = await client.query(
      'SELECT * FROM leads WHERE id = $1 AND status = $2',
      [leadId, 'proposed']
    );

    if (existingLead.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'Lead not found or not ready for activation',
        message: 'Lead must be in proposed status to activate',
        service: 'gateway'
      });
    }

    const lead = existingLead.rows[0];

    // Generate customer account number
    const accountNumber = await generateAccountNumber();

    // Hash password
    const passwordHash = await bcrypt.hash(customerPassword, 12);

    // Create customer account
    const customerResult = await client.query(`
      INSERT INTO customers (
        customer_account_number, email, password_hash, first_name, last_name,
        phone, company_name, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
      RETURNING id, customer_account_number, email, first_name, last_name
    `, [accountNumber, customerEmail, passwordHash, customerFirstName, customerLastName, customerPhone, lead.company_name]);

    const customer = customerResult.rows[0];

    // Create subscriptions for selected services
    const subscriptions = [];
    for (const service of selectedServices) {
      const serviceAccountNumber = await generateServiceAccountNumber();

      const subscriptionResult = await client.query(`
        INSERT INTO customer_subscriptions (
          customer_id, service_id, plan_id, service_account_id,
          subscription_start_date, status
        )
        VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, 'active')
        RETURNING id, service_account_id, service_id, plan_id,
          (SELECT name FROM services WHERE id = $2) AS service_name
      `, [customer.id, service.serviceId, service.planId, serviceAccountNumber]);

      subscriptions.push(subscriptionResult.rows[0]);
    }

    // Update lead status
    await client.query(`
      UPDATE leads
      SET status = 'activated', updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [leadId]);

    await client.query('COMMIT');

    // Provision microservices for any service-specific subscriptions (non-blocking)
    const LOGISTICS_URL = process.env.LOGISTICS_SERVICE_URL || 'http://localhost:3002';
    for (const sub of subscriptions) {
      if (sub.service_name === 'logistics-service') {
        axios.post(`${LOGISTICS_URL}/internal/provision`, {
          serviceAccountId: sub.service_account_id,
          customerId: customer.id,
          maxVehicles: 10,
          maxDrivers: 20,
          deploymentMode: 'cloud',
        }, {
          headers: { 'x-internal-secret': process.env.INTERNAL_SERVICE_SECRET || 'axymix_internal_service_secret_2026' },
        }).catch(err => console.error('Logistics provision failed:', err.message));
      }
    }

    // Generate JWT token
    const token = jwt.sign(
      { 
        customerId: customer.id,
        email: customer.email,
        customerAccountNumber: customer.customer_account_number
      },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Send activation email
    emailService.sendActivationEmail(customer, subscriptions).catch(err => console.error('Activation email failed:', err.message));

    res.status(201).json({
      message: 'Customer activated successfully',
      customer,
      subscriptions,
      token
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Activate customer error:', error);
    res.status(500).json({
      error: 'Failed to activate customer',
      message: 'An error occurred while activating customer',
      service: 'gateway'
    });
  } finally {
    client.release();
  }
};

// Helper functions

const generateAccountNumber = async () => {
  const prefix = 'AXY';
  const random = Math.floor(Math.random() * 100000000).toString().padStart(8, '0');
  return `${prefix}${random}`;
};

const generateServiceAccountNumber = async () => {
  const prefix = 'SVC';
  const random = Math.floor(Math.random() * 100000000).toString().padStart(8, '0');
  return `${prefix}${random}`;
};


module.exports = {
  createLead,
  getLeads,
  getLead,
  updateLead,
  assignLead,
  proposePlan,
  activateCustomer
};
