const express = require('express');
const { body, validationResult } = require('express-validator');
const {
  getEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  respondToEvent,
  getAvailability,
  startMeeting,
  joinMeeting,
} = require('../controllers/calendarController');
const { authenticateToken, requireAxymixStaff, requirePermission } = require('../middleware/auth');

const router = express.Router();

const isStaff = [authenticateToken, requireAxymixStaff, requirePermission('view_customers')];

// Staff — list events for visible range
router.get('/events', isStaff, async (req, res, next) => {
  try { await getEvents(req, res); } catch (err) { next(err); }
});

// Staff — create event
router.post('/events', [
  ...isStaff,
  body('title').trim().isLength({ min: 1 }),
  body('eventType').isIn(['internal_meeting', 'customer_demo', 'personal_block', 'scheduled_call']),
  body('startAt').isISO8601(),
  body('endAt').isISO8601(),
  body('attendeeIds').optional().isArray(),
  body('attendeeIds.*').optional().isUUID(),
  body('description').optional().isLength({ max: 2000 }),
  body('demoRequestId').optional({ nullable: true }).isUUID(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await createEvent(req, res);
  } catch (err) { next(err); }
});

// Staff — update event
router.patch('/events/:id', [
  ...isStaff,
  body('title').optional().trim().isLength({ min: 1 }),
  body('startAt').optional().isISO8601(),
  body('endAt').optional().isISO8601(),
  body('attendeeIds').optional().isArray(),
  body('attendeeIds.*').optional().isUUID(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await updateEvent(req, res);
  } catch (err) { next(err); }
});

// Staff — delete event
router.delete('/events/:id', isStaff, async (req, res, next) => {
  try { await deleteEvent(req, res); } catch (err) { next(err); }
});

// Staff — accept or decline invite
router.post('/events/:id/respond', [
  ...isStaff,
  body('status').isIn(['accepted', 'declined']),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await respondToEvent(req, res);
  } catch (err) { next(err); }
});

// Staff — get busy slots for given staff members
router.get('/availability', isStaff, async (req, res, next) => {
  try { await getAvailability(req, res); } catch (err) { next(err); }
});

// Staff — start meeting (creates LiveKit room, returns token)
router.post('/events/:id/start-meeting', isStaff, async (req, res, next) => {
  try { await startMeeting(req, res); } catch (err) { next(err); }
});

// Public — join a meeting room by name (visitor link from email)
router.post('/meeting/:roomName/join', [
  body('participantName').trim().isLength({ min: 1 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Validation failed', details: errors.array() });
    await joinMeeting(req, res);
  } catch (err) { next(err); }
});

module.exports = router;
