const { emailQueue } = require('./queue');
const { EMAIL_TYPES } = require('./types');
const config = require('../config');

const isDevMode = () => !config.email.brevoApiKey;

// Enqueues an email job. All sends are async and retried on failure.
const enqueue = (type, to, toName, data) =>
  emailQueue.add(type, { type, to, toName, data });

// ── Public send functions ─────────────────────────────────────────────────────

const sendOtpEmail = (to, name, code) =>
  enqueue(EMAIL_TYPES.OTP, to, name, { name, code });

const sendLeadNotification = (lead) =>
  enqueue(EMAIL_TYPES.LEAD_NOTIFICATION, config.email.salesEmail, 'Axymix Sales', {
    company_name:       lead.company_name,
    contact_name:       lead.contact_name,
    contact_email:      lead.contact_email,
    contact_phone:      lead.contact_phone || 'Not provided',
    fleet_size:         lead.fleet_size || 'Not specified',
    current_challenges: lead.current_challenges,
    submitted_at:       new Date(lead.created_at).toLocaleString(),
  });

const sendAssignmentNotification = (lead, assignedToEmail) =>
  enqueue(EMAIL_TYPES.LEAD_ASSIGNMENT, assignedToEmail, null, {
    company_name:  lead.company_name,
    contact_name:  lead.contact_name,
    contact_email: lead.contact_email,
    status:        lead.status,
  });

const sendProposalEmail = (lead) =>
  enqueue(EMAIL_TYPES.PROPOSAL, lead.contact_email, lead.contact_name, {
    contact_name:   lead.contact_name,
    proposed_plan:  lead.proposed_plan,
    proposed_price: lead.proposed_price,
    notes:          lead.notes,
  });

const sendActivationEmail = (customer, subscriptions) =>
  enqueue(EMAIL_TYPES.ACCOUNT_ACTIVATION, customer.email, `${customer.first_name} ${customer.last_name}`, {
    first_name:               customer.first_name,
    last_name:                customer.last_name,
    customer_account_number:  customer.customer_account_number,
    email:                    customer.email,
    subscriptions,
    login_url:                `${config.server.frontendUrls[0]}/login`,
  });

const sendPasswordResetEmail = (to, name, resetToken) =>
  enqueue(EMAIL_TYPES.PASSWORD_RESET, to, name, {
    email:     to,
    reset_url: `${config.server.frontendUrls[0]}/reset-password?token=${resetToken}`,
  });

const sendStaffInviteEmail = (to, roleDisplayName, invitedByName) =>
  enqueue(EMAIL_TYPES.STAFF_INVITE, to, to, {
    email:             to,
    role_display_name: roleDisplayName,
    invited_by:        invitedByName,
    login_url:         `${config.server.frontendUrls[0]}/login`,
  });

const sendDriverWelcomeEmail = (to, firstName, tempPassword, companyName) =>
  enqueue(EMAIL_TYPES.DRIVER_WELCOME, to, firstName, {
    first_name:   firstName,
    email:        to,
    temp_password: tempPassword,
    company_name: companyName || 'Your company',
  });

const sendDemoRequestNotification = (demo) =>
  enqueue(EMAIL_TYPES.DEMO_REQUEST_NOTIFY, config.email.salesEmail, 'Axymix Sales', {
    name:                demo.name,
    email:               demo.email,
    phone:               demo.phone,
    company:             demo.company,
    preferred_time:      demo.preferred_time || 'Not specified',
    message:             demo.message || '',
    submitted_at:        new Date(demo.created_at).toLocaleString(),
  });

const sendDemoRequestAssigned = (demo, staff) =>
  enqueue(EMAIL_TYPES.DEMO_REQUEST_ASSIGNED, `${staff.first_name}@axymix.com`, staff.first_name, {
    staff_name:   staff.first_name,
    contact_name: demo.name,
    contact_email: demo.email,
    contact_phone: demo.phone,
    company:      demo.company,
    preferred_time: demo.preferred_time || 'Not specified',
  });

const sendMeetingInvite = (to, firstName, eventTitle, joinUrl) =>
  enqueue(EMAIL_TYPES.MEETING_INVITE, to, firstName, {
    first_name: firstName,
    event_title: eventTitle,
    join_url:   joinUrl,
  });

module.exports = {
  isDevMode,
  sendOtpEmail,
  sendLeadNotification,
  sendAssignmentNotification,
  sendProposalEmail,
  sendActivationEmail,
  sendPasswordResetEmail,
  sendStaffInviteEmail,
  sendDriverWelcomeEmail,
  sendDemoRequestNotification,
  sendDemoRequestAssigned,
  sendMeetingInvite,
};
