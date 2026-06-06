const EMAIL_TYPES = Object.freeze({
  OTP:               'otp',
  LEAD_NOTIFICATION: 'lead-notification',
  LEAD_ASSIGNMENT:   'lead-assignment',
  PROPOSAL:          'proposal',
  ACCOUNT_ACTIVATION:'account-activation',
  PASSWORD_RESET:    'password-reset',
  STAFF_INVITE:      'staff-invite',
  DRIVER_WELCOME:         'driver-welcome',
  DEMO_REQUEST_NOTIFY:    'demo-request-notify',
  DEMO_REQUEST_ASSIGNED:  'demo-request-assigned',
  MEETING_INVITE:         'meeting-invite',
});

// Maps each type to its Handlebars template filename and subject line
const EMAIL_META = Object.freeze({
  [EMAIL_TYPES.OTP]: {
    template: 'otp',
    subject:  'Your Axymix Chat Verification Code',
  },
  [EMAIL_TYPES.LEAD_NOTIFICATION]: {
    template: 'lead-notification',
    subject:  'New Lead Registration',
  },
  [EMAIL_TYPES.LEAD_ASSIGNMENT]: {
    template: 'lead-assignment',
    subject:  'Lead Assigned to You',
  },
  [EMAIL_TYPES.PROPOSAL]: {
    template: 'proposal',
    subject:  'Your Axymix Service Proposal',
  },
  [EMAIL_TYPES.ACCOUNT_ACTIVATION]: {
    template: 'account-activation',
    subject:  'Welcome to Axymix — Account Activated',
  },
  [EMAIL_TYPES.PASSWORD_RESET]: {
    template: 'password-reset',
    subject:  'Reset your Axymix password',
  },
  [EMAIL_TYPES.STAFF_INVITE]: {
    template: 'staff-invite',
    subject:  'You have been added to the Axymix team',
  },
  [EMAIL_TYPES.DRIVER_WELCOME]: {
    template: 'driver-welcome',
    subject:  'Welcome to Axymix Driver App — Your Login Credentials',
  },
  [EMAIL_TYPES.DEMO_REQUEST_NOTIFY]: {
    template: 'demo-request-notify',
    subject:  'New Demo Request',
  },
  [EMAIL_TYPES.DEMO_REQUEST_ASSIGNED]: {
    template: 'demo-request-assigned',
    subject:  'Demo Request Assigned to You',
  },
  [EMAIL_TYPES.MEETING_INVITE]: {
    template: 'meeting-invite',
    subject:  'You have been invited to a meeting',
  },
});

module.exports = { EMAIL_TYPES, EMAIL_META };
