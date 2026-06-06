import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import './App.css';
import { AuthProvider } from './contexts/AuthContext';
import { ChatProvider } from './contexts/ChatContext';
import { CallProvider } from './contexts/CallContext';
import CallModal from './components/CallModal';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ChatWidget from './components/ChatWidget';
import ProtectedRoute from './components/ProtectedRoute';
import ProtectedAdminRoute from './components/ProtectedAdminRoute';
import ProtectedLogisticsRoute from './components/ProtectedLogisticsRoute';
import ErrorBoundary from './components/ErrorBoundary';
import NotFound from './pages/NotFound';
import Home from './pages/Home';
import Services from './pages/Services';
import About from './pages/About';
import Contact from './pages/Contact';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminCustomers from './pages/admin/AdminCustomers';
import AdminCustomerDetail from './pages/admin/AdminCustomerDetail';
import AdminSessions from './pages/admin/AdminSessions';
import AdminStaff from './pages/admin/AdminStaff';
import AdminRoles from './pages/admin/AdminRoles';
import AdminServices from './pages/admin/AdminServices';
import AdminChat from './pages/admin/AdminChat';
import AdminTasks from './pages/admin/AdminTasks';
import AdminTaskDetail from './pages/admin/AdminTaskDetail';
import AdminStaffChat from './pages/admin/AdminStaffChat';
import AdminInfrastructure from './pages/admin/AdminInfrastructure';
import AdminSecurity from './pages/admin/AdminSecurity';
import AdminDemoRequests from './pages/admin/AdminDemoRequests';
import AdminCalendar from './pages/admin/AdminCalendar';
import MeetingJoin from './pages/MeetingJoin';
import MeetingRoom from './pages/MeetingRoom';
import CustomerDashboard from './pages/CustomerDashboard';
import LogisticsDashboard from './pages/logistics/LogisticsDashboard';
import LogisticsVehicles from './pages/logistics/LogisticsVehicles';
import LogisticsDrivers from './pages/logistics/LogisticsDrivers';
import LogisticsRoutes from './pages/logistics/LogisticsRoutes';
import LogisticsTracking from './pages/logistics/LogisticsTracking';
import LogisticsCompliance from './pages/logistics/LogisticsCompliance';
import LogisticsDispatcher from './pages/logistics/LogisticsDispatcher';

// Renders public chrome (Navbar + Footer) only outside /admin
const AppShell = () => {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin') || location.pathname.startsWith('/logistics');

  return (
    <>
      {!isAdmin && <Navbar />}
      <main>
        <Routes>
          {/* Public */}
          <Route path="/" element={<Home />} />
          <Route path="/services" element={<Services />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Customer */}
          <Route path="/dashboard" element={<ProtectedRoute><CustomerDashboard /></ProtectedRoute>} />

          {/* Logistics */}
          <Route path="/logistics" element={<ProtectedLogisticsRoute><LogisticsDashboard /></ProtectedLogisticsRoute>} />
          <Route path="/logistics/vehicles" element={<ProtectedLogisticsRoute><LogisticsVehicles /></ProtectedLogisticsRoute>} />
          <Route path="/logistics/drivers" element={<ProtectedLogisticsRoute><LogisticsDrivers /></ProtectedLogisticsRoute>} />
          <Route path="/logistics/routes" element={<ProtectedLogisticsRoute><LogisticsRoutes /></ProtectedLogisticsRoute>} />
          <Route path="/logistics/tracking" element={<ProtectedLogisticsRoute><LogisticsTracking /></ProtectedLogisticsRoute>} />
          <Route path="/logistics/compliance" element={<ProtectedLogisticsRoute><LogisticsCompliance /></ProtectedLogisticsRoute>} />
          <Route path="/logistics/dispatcher" element={<ProtectedLogisticsRoute><LogisticsDispatcher /></ProtectedLogisticsRoute>} />

          {/* Admin — AdminLayout provides its own sidebar + topbar */}
          <Route path="/admin" element={<ProtectedAdminRoute><AdminDashboard /></ProtectedAdminRoute>} />
          <Route path="/admin/customers" element={<ProtectedAdminRoute><AdminCustomers /></ProtectedAdminRoute>} />
          <Route path="/admin/customers/:id" element={<ProtectedAdminRoute><AdminCustomerDetail /></ProtectedAdminRoute>} />
          <Route path="/admin/sessions" element={<ProtectedAdminRoute><AdminSessions /></ProtectedAdminRoute>} />
          <Route path="/admin/staff" element={<ProtectedAdminRoute><AdminStaff /></ProtectedAdminRoute>} />
          <Route path="/admin/roles" element={<ProtectedAdminRoute><AdminRoles /></ProtectedAdminRoute>} />
          <Route path="/admin/services" element={<ProtectedAdminRoute><AdminServices /></ProtectedAdminRoute>} />
          <Route path="/admin/chat" element={<ProtectedAdminRoute><AdminChat /></ProtectedAdminRoute>} />
          <Route path="/admin/tasks" element={<ProtectedAdminRoute><AdminTasks /></ProtectedAdminRoute>} />
          <Route path="/admin/tasks/:taskId" element={<ProtectedAdminRoute><AdminTaskDetail /></ProtectedAdminRoute>} />
          <Route path="/admin/staff-chat" element={<ProtectedAdminRoute><AdminStaffChat /></ProtectedAdminRoute>} />
          <Route path="/admin/infrastructure" element={<ProtectedAdminRoute><AdminInfrastructure /></ProtectedAdminRoute>} />
          <Route path="/admin/security" element={<ProtectedAdminRoute><AdminSecurity /></ProtectedAdminRoute>} />
          <Route path="/admin/demo-requests" element={<ProtectedAdminRoute><AdminDemoRequests /></ProtectedAdminRoute>} />
          <Route path="/admin/calendar" element={<ProtectedAdminRoute><AdminCalendar /></ProtectedAdminRoute>} />
          <Route path="/meeting/:roomName" element={<MeetingJoin />} />
          <Route path="/meeting/:roomName/room" element={<MeetingRoom />} />

          {/* 404 — must be last */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!isAdmin && <Footer />}
      {/* Chat widget shown on all public + customer pages; hidden for staff */}
      {!isAdmin && <ChatWidget />}
    </>
  );
};

function AppWithCall() {
  return (
    <CallProvider>
      <div className="app">
        <AppShell />
        <CallModal />
      </div>
    </CallProvider>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Router>
          <ChatProvider>
            <AppWithCall />
          </ChatProvider>
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;