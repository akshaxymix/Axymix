const express = require('express');
const { authenticateToken, requireAxymixStaff, requirePermission } = require('../middleware/auth');
const {
  getStats,
  listCustomers, getCustomer, updateCustomer, setCustomerStatus, forceLogout, resetPassword,
  listSessions, killSession,
  listStaff, inviteStaff, updateStaffRole, removeStaff,
  listRoles, createRole, updateRole, deleteRole,
  getServiceStats,
} = require('../controllers/adminController');

const router = express.Router();

// All admin routes require a valid JWT + Axymix staff membership
router.use(authenticateToken, requireAxymixStaff);

// Stats
router.get('/stats', requirePermission('view_customers'), getStats);

// Customers
router.get('/customers',               requirePermission('view_customers'),    listCustomers);
router.get('/customers/:id',           requirePermission('view_customers'),    getCustomer);
router.patch('/customers/:id',         requirePermission('edit_customers'),    updateCustomer);
router.patch('/customers/:id/status',  requirePermission('suspend_customers'), setCustomerStatus);
router.delete('/customers/:id/sessions', requirePermission('kill_sessions'),   forceLogout);
router.post('/customers/:id/reset-password', requirePermission('suspend_customers'), resetPassword);

// Sessions
router.get('/sessions',            requirePermission('view_sessions'), listSessions);
router.delete('/sessions/:sessionId', requirePermission('kill_sessions'), killSession);

// Staff — only staff managers can touch these
router.get('/staff',                requirePermission('manage_staff'), listStaff);
router.post('/staff',               requirePermission('manage_staff'), inviteStaff);
router.patch('/staff/:staffId',     requirePermission('manage_staff'), updateStaffRole);
router.delete('/staff/:staffId',    requirePermission('manage_staff'), removeStaff);

// Roles — only role managers
router.get('/roles',               requirePermission('manage_roles'), listRoles);
router.post('/roles',              requirePermission('manage_roles'), createRole);
router.patch('/roles/:roleId',     requirePermission('manage_roles'), updateRole);
router.delete('/roles/:roleId',    requirePermission('manage_roles'), deleteRole);

// Service stats
router.get('/services/stats', requirePermission('view_service_stats'), getServiceStats);

module.exports = router;
