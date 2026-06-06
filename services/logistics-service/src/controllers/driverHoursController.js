const { Pool } = require('pg');
const moment = require('moment');
const { v4: uuidv4 } = require('uuid');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// FMCSA Compliance Rules
const COMPLIANCE_RULES = {
  MAX_DAILY_DRIVING_HOURS: 11,
  MAX_DAILY_ON_DUTY_HOURS: 14,
  MAX_WEEKLY_DRIVING_HOURS: 60,
  MAX_CYCLE_DRIVING_HOURS: 70, // 8-day cycle
  MIN_BREAK_DURATION_MINUTES: 30,
  MIN_OFF_DUTY_HOURS: 10,
  MIN_CYCLE_RESET_HOURS: 34 // 34-hour restart
};

// Get driver hours history
const getDriverHours = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;
  const { startDate, endDate, limit = 100 } = req.query;

  try {
    let query = `
      SELECT dh.*, d.first_name || ' ' || d.last_name as driver_name
      FROM driver_hours_logs dh
      JOIN logistics_drivers d ON dh.driver_id = d.id
      WHERE dh.service_account_id = $1 AND dh.driver_id = $2
    `;
    
    const params = [serviceAccountId, driverId];
    let paramIndex = 3;

    if (startDate) {
      query += ` AND dh.occurred_at >= $${paramIndex}`;
      params.push(startDate);
      paramIndex++;
    }

    if (endDate) {
      query += ` AND dh.occurred_at <= $${paramIndex}`;
      params.push(endDate);
      paramIndex++;
    }

    query += ` ORDER BY dh.occurred_at DESC LIMIT $${paramIndex}`;
    params.push(limit);

    const result = await db.query(query, params);

    res.status(200).json({
      hours: result.rows,
      count: result.rows.length
    });

  } catch (error) {
    console.error('Get driver hours error:', error);
    res.status(500).json({
      error: 'Failed to fetch driver hours',
      message: 'An error occurred while fetching driver hours',
      service: 'logistics-service'
    });
  }
};

// Clock in driver
const clockIn = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;
  const { location, notes } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if driver is already on duty
    const activeShift = await client.query(`
      SELECT id FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2
      AND event_type = 'clock_in'
      AND NOT EXISTS (
        SELECT 1 FROM driver_hours_logs dh2
        WHERE dh2.service_account_id = $1 AND dh2.driver_id = $2
        AND dh2.event_type = 'clock_out'
        AND dh2.occurred_at > driver_hours_logs.occurred_at
      )
    `, [serviceAccountId, driverId]);

    if (activeShift.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Driver already on duty',
        message: 'Driver is currently clocked in',
        service: 'logistics-service'
      });
    }

    // Check compliance - minimum rest period
    const lastShift = await client.query(`
      SELECT occurred_at FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2
      AND event_type = 'clock_out'
      ORDER BY occurred_at DESC
      LIMIT 1
    `, [serviceAccountId, driverId]);

    if (lastShift.rows.length > 0) {
      const lastClockOut = moment(lastShift.rows[0].occurred_at);
      const now = moment();
      const hoursSinceLastShift = now.diff(lastClockOut, 'hours', true);

      if (hoursSinceLastShift < COMPLIANCE_RULES.MIN_OFF_DUTY_HOURS) {
        await client.query('ROLLBACK');
        return res.status(403).json({
          error: 'Insufficient rest period',
          message: `Driver needs at least ${COMPLIANCE_RULES.MIN_OFF_DUTY_HOURS} hours off duty`,
          service: 'logistics-service'
        });
      }
    }

    // Create clock-in entry
    const shiftId = uuidv4();
    const result = await client.query(`
      INSERT INTO driver_hours_logs (
        service_account_id, driver_id, shift_id, event_type,
        location_lat, location_lng, notes
      )
      VALUES ($1, $2, $3, 'clock_in', $4, $5, $6)
      RETURNING *
    `, [
      serviceAccountId, driverId, shiftId,
      location?.lat, location?.lng, notes
    ]);

    // Update driver status
    await client.query(`
      UPDATE logistics_drivers
      SET is_on_duty = true
      WHERE service_account_id = $1 AND id = $2
    `, [serviceAccountId, driverId]);

    await client.query('COMMIT');

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('driver_clocked_in', {
      driverId,
      shiftId,
      timestamp: new Date().toISOString(),
      location
    });

    res.status(201).json({
      message: 'Driver clocked in successfully',
      log: result.rows[0]
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Clock in error:', error);
    res.status(500).json({
      error: 'Failed to clock in driver',
      message: 'An error occurred while clocking in driver',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Clock out driver
const clockOut = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;
  const { location, notes } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Find active clock-in
    const activeShift = await client.query(`
      SELECT shift_id, occurred_at as clock_in_time
      FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2
      AND event_type = 'clock_in'
      AND NOT EXISTS (
        SELECT 1 FROM driver_hours_logs dh2
        WHERE dh2.service_account_id = $1 AND dh2.driver_id = $2
        AND dh2.event_type = 'clock_out'
        AND dh2.occurred_at > driver_hours_logs.occurred_at
      )
      ORDER BY occurred_at DESC
      LIMIT 1
    `, [serviceAccountId, driverId]);

    if (activeShift.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'No active shift',
        message: 'Driver is not currently clocked in',
        service: 'logistics-service'
      });
    }

    const { shiftId, clock_in_time } = activeShift.rows[0];

    // Calculate shift duration
    const clockIn = moment(clock_in_time);
    const now = moment();
    const shiftDuration = now.diff(clockIn, 'hours', true);

    // Check compliance - maximum on-duty hours
    if (shiftDuration > COMPLIANCE_RULES.MAX_DAILY_ON_DUTY_HOURS) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        error: 'Maximum on-duty hours exceeded',
        message: `Driver cannot exceed ${COMPLIANCE_RULES.MAX_DAILY_ON_DUTY_HOURS} hours on duty`,
        service: 'logistics-service'
      });
    }

    // Create clock-out entry
    const result = await client.query(`
      INSERT INTO driver_hours_logs (
        service_account_id, driver_id, shift_id, event_type,
        location_lat, location_lng, notes
      )
      VALUES ($1, $2, $3, 'clock_out', $4, $5, $6)
      RETURNING *
    `, [
      serviceAccountId, driverId, shiftId,
      location?.lat, location?.lng, notes
    ]);

    // Update driver status
    await client.query(`
      UPDATE logistics_drivers
      SET is_on_duty = false
      WHERE service_account_id = $1 AND id = $2
    `, [serviceAccountId, driverId]);

    await client.query('COMMIT');

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('driver_clocked_out', {
      driverId,
      shiftId,
      shiftDuration,
      timestamp: new Date().toISOString(),
      location
    });

    res.status(201).json({
      message: 'Driver clocked out successfully',
      log: result.rows[0],
      shiftDuration
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Clock out error:', error);
    res.status(500).json({
      error: 'Failed to clock out driver',
      message: 'An error occurred while clocking out driver',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Start break
const startBreak = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;
  const { location, notes } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Check if driver is on duty
    const activeShift = await client.query(`
      SELECT shift_id FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2
      AND event_type = 'clock_in'
      AND NOT EXISTS (
        SELECT 1 FROM driver_hours_logs dh2
        WHERE dh2.service_account_id = $1 AND dh2.driver_id = $2
        AND dh2.event_type = 'clock_out'
        AND dh2.occurred_at > driver_hours_logs.occurred_at
      )
      ORDER BY occurred_at DESC
      LIMIT 1
    `, [serviceAccountId, driverId]);

    if (activeShift.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'No active shift',
        message: 'Driver must be clocked in to start a break',
        service: 'logistics-service'
      });
    }

    const { shiftId } = activeShift.rows[0];

    // Check if already on break
    const activeBreak = await client.query(`
      SELECT id FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2 AND shift_id = $3
      AND event_type = 'break_start'
      AND NOT EXISTS (
        SELECT 1 FROM driver_hours_logs dh2
        WHERE dh2.service_account_id = $1 AND dh2.driver_id = $2 AND dh2.shift_id = $3
        AND dh2.event_type = 'break_end'
        AND dh2.occurred_at > driver_hours_logs.occurred_at
      )
    `, [serviceAccountId, driverId, shiftId]);

    if (activeBreak.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Already on break',
        message: 'Driver is currently on a break',
        service: 'logistics-service'
      });
    }

    // Create break start entry
    const result = await client.query(`
      INSERT INTO driver_hours_logs (
        service_account_id, driver_id, shift_id, event_type,
        location_lat, location_lng, notes
      )
      VALUES ($1, $2, $3, 'break_start', $4, $5, $6)
      RETURNING *
    `, [
      serviceAccountId, driverId, shiftId,
      location?.lat, location?.lng, notes
    ]);

    await client.query('COMMIT');

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('driver_break_started', {
      driverId,
      shiftId,
      timestamp: new Date().toISOString(),
      location
    });

    res.status(201).json({
      message: 'Break started successfully',
      log: result.rows[0]
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Start break error:', error);
    res.status(500).json({
      error: 'Failed to start break',
      message: 'An error occurred while starting break',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// End break
const endBreak = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;
  const { location, notes } = req.body;

  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    // Find active break
    const activeBreak = await client.query(`
      SELECT shift_id, occurred_at as break_start_time
      FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2
      AND event_type = 'break_start'
      AND NOT EXISTS (
        SELECT 1 FROM driver_hours_logs dh2
        WHERE dh2.service_account_id = $1 AND dh2.driver_id = $2
        AND dh2.shift_id = driver_hours_logs.shift_id
        AND dh2.event_type = 'break_end'
        AND dh2.occurred_at > driver_hours_logs.occurred_at
      )
      ORDER BY occurred_at DESC
      LIMIT 1
    `, [serviceAccountId, driverId]);

    if (activeBreak.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        error: 'No active break',
        message: 'Driver is not currently on a break',
        service: 'logistics-service'
      });
    }

    const { shiftId, break_start_time } = activeBreak.rows[0];

    // Calculate break duration
    const breakStart = moment(break_start_time);
    const now = moment();
    const breakDuration = now.diff(breakStart, 'minutes', true);

    // Check compliance - minimum break duration
    if (breakDuration < COMPLIANCE_RULES.MIN_BREAK_DURATION_MINUTES) {
      await client.query('ROLLBACK');
      return res.status(403).json({
        error: 'Minimum break duration not met',
        message: `Break must be at least ${COMPLIANCE_RULES.MIN_BREAK_DURATION_MINUTES} minutes`,
        service: 'logistics-service'
      });
    }

    // Create break end entry
    const result = await client.query(`
      INSERT INTO driver_hours_logs (
        service_account_id, driver_id, shift_id, event_type,
        location_lat, location_lng, notes
      )
      VALUES ($1, $2, $3, 'break_end', $4, $5, $6)
      RETURNING *
    `, [
      serviceAccountId, driverId, shiftId,
      location?.lat, location?.lng, notes
    ]);

    await client.query('COMMIT');

    // Emit real-time update
    const io = req.app.get('io');
    io.to(`service-${serviceAccountId}`).emit('driver_break_ended', {
      driverId,
      shiftId,
      breakDuration,
      timestamp: new Date().toISOString(),
      location
    });

    res.status(201).json({
      message: 'Break ended successfully',
      log: result.rows[0],
      breakDuration
    });

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('End break error:', error);
    res.status(500).json({
      error: 'Failed to end break',
      message: 'An error occurred while ending break',
      service: 'logistics-service'
    });
  } finally {
    client.release();
  }
};

// Get compliance report
const getComplianceReport = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;
  const { startDate, endDate } = req.query;

  try {
    const start = startDate ? moment(startDate) : moment().subtract(7, 'days');
    const end = endDate ? moment(endDate) : moment();

    // Calculate daily and weekly hours
    const dailyHoursQuery = `
      SELECT 
        DATE(occurred_at) as date,
        SUM(CASE 
          WHEN event_type = 'clock_in' THEN 0
          WHEN event_type = 'clock_out' THEN 
            EXTRACT(EPOCH FROM (occurred_at - LAG(occurred_at) OVER (
              PARTITION BY DATE(occurred_at), driver_id 
              ORDER BY occurred_at
            ))) / 3600
          ELSE 0
        END) as on_duty_hours,
        SUM(CASE 
          WHEN event_type = 'break_start' THEN 0
          WHEN event_type = 'break_end' THEN 
            EXTRACT(EPOCH FROM (occurred_at - LAG(occurred_at) OVER (
              PARTITION BY DATE(occurred_at), driver_id 
              ORDER BY occurred_at
            ))) / 3600
          ELSE 0
        END) as break_hours
      FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2
      AND occurred_at BETWEEN $3 AND $4
      GROUP BY DATE(occurred_at)
      ORDER BY date DESC
    `;

    const dailyResult = await db.query(dailyHoursQuery, [
      serviceAccountId, driverId, start.toISOString(), end.toISOString()
    ]);

    // Calculate weekly totals
    let weeklyDrivingHours = 0;
    let weeklyOnDutyHours = 0;
    let violations = [];

    dailyResult.rows.forEach(day => {
      const drivingHours = day.on_duty_hours - day.break_hours;
      weeklyDrivingHours += drivingHours;
      weeklyOnDutyHours += day.on_duty_hours;

      // Check for violations
      if (drivingHours > COMPLIANCE_RULES.MAX_DAILY_DRIVING_HOURS) {
        violations.push({
          type: 'daily_driving',
          date: day.date,
          limit: COMPLIANCE_RULES.MAX_DAILY_DRIVING_HOURS,
          actual: drivingHours
        });
      }

      if (day.on_duty_hours > COMPLIANCE_RULES.MAX_DAILY_ON_DUTY_HOURS) {
        violations.push({
          type: 'daily_on_duty',
          date: day.date,
          limit: COMPLIANCE_RULES.MAX_DAILY_ON_DUTY_HOURS,
          actual: day.on_duty_hours
        });
      }
    });

    // Check weekly violations
    if (weeklyDrivingHours > COMPLIANCE_RULES.MAX_WEEKLY_DRIVING_HOURS) {
      violations.push({
        type: 'weekly_driving',
        date: end.format('YYYY-MM-DD'),
        limit: COMPLIANCE_RULES.MAX_WEEKLY_DRIVING_HOURS,
        actual: weeklyDrivingHours
      });
    }

    res.status(200).json({
      period: {
        start: start.format('YYYY-MM-DD'),
        end: end.format('YYYY-MM-DD')
      },
      summary: {
        weeklyDrivingHours: Math.round(weeklyDrivingHours * 100) / 100,
        weeklyOnDutyHours: Math.round(weeklyOnDutyHours * 100) / 100,
        violations: violations.length
      },
      dailyBreakdown: dailyResult.rows,
      violations,
      complianceRules: COMPLIANCE_RULES
    });

  } catch (error) {
    console.error('Get compliance report error:', error);
    res.status(500).json({
      error: 'Failed to fetch compliance report',
      message: 'An error occurred while fetching compliance report',
      service: 'logistics-service'
    });
  }
};

// Get weekly summary
const getWeeklySummary = async (req, res) => {
  const { serviceAccountId } = req.serviceContext;
  const { driverId } = req.params;

  try {
    const weekStart = moment().startOf('week');
    const weekEnd = moment().endOf('week');

    const summaryQuery = `
      SELECT 
        COUNT(CASE WHEN event_type = 'clock_in' THEN 1 END) as shifts_worked,
        SUM(CASE 
          WHEN event_type = 'clock_out' THEN 
            EXTRACT(EPOCH FROM (occurred_at - LAG(occurred_at) OVER (
              PARTITION BY shift_id 
              ORDER BY occurred_at
            ))) / 3600
          ELSE 0
        END) as total_on_duty_hours,
        SUM(CASE 
          WHEN event_type = 'break_end' THEN 
            EXTRACT(EPOCH FROM (occurred_at - LAG(occurred_at) OVER (
              PARTITION BY shift_id 
              ORDER BY occurred_at
            ))) / 3600
          ELSE 0
        END) as total_break_hours,
        MAX(occurred_at) as last_activity
      FROM driver_hours_logs
      WHERE service_account_id = $1 AND driver_id = $2
      AND occurred_at BETWEEN $3 AND $4
    `;

    const result = await db.query(summaryQuery, [
      serviceAccountId, driverId, weekStart.toISOString(), weekEnd.toISOString()
    ]);

    const summary = result.rows[0];
    const drivingHours = (summary.total_on_duty_hours || 0) - (summary.total_break_hours || 0);

    res.status(200).json({
      week: {
        start: weekStart.format('YYYY-MM-DD'),
        end: weekEnd.format('YYYY-MM-DD')
      },
      summary: {
        shiftsWorked: parseInt(summary.shifts_worked) || 0,
        totalOnDutyHours: Math.round((summary.total_on_duty_hours || 0) * 100) / 100,
        totalBreakHours: Math.round((summary.total_break_hours || 0) * 100) / 100,
        totalDrivingHours: Math.round(drivingHours * 100) / 100,
        lastActivity: summary.last_activity
      },
      complianceStatus: {
        dailyDrivingLimit: COMPLIANCE_RULES.MAX_DAILY_DRIVING_HOURS,
        weeklyDrivingLimit: COMPLIANCE_RULES.MAX_WEEKLY_DRIVING_HOURS,
        isCompliant: drivingHours <= COMPLIANCE_RULES.MAX_WEEKLY_DRIVING_HOURS
      }
    });

  } catch (error) {
    console.error('Get weekly summary error:', error);
    res.status(500).json({
      error: 'Failed to fetch weekly summary',
      message: 'An error occurred while fetching weekly summary',
      service: 'logistics-service'
    });
  }
};

module.exports = {
  getDriverHours,
  clockIn,
  clockOut,
  startBreak,
  endBreak,
  getComplianceReport,
  getWeeklySummary
};
