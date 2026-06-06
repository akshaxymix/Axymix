import { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw, Clock, AlertTriangle, CheckCircle, XCircle,
  LogIn, LogOut, Coffee, CoffeeIcon, AlertCircle, ChevronDown, ChevronUp, User
} from 'lucide-react';
import LogisticsLayout from '../../components/LogisticsLayout';
import apiService from '../../services/apiService';

const RULES = {
  MAX_DAILY_DRIVING_HOURS: 11,
  MAX_DAILY_ON_DUTY_HOURS: 14,
  MAX_WEEKLY_DRIVING_HOURS: 60,
  MIN_BREAK_DURATION_MINUTES: 30,
  MIN_OFF_DUTY_HOURS: 10,
};

const HoursBar = ({ value, max, warn, danger }) => {
  const pct = Math.min((value / max) * 100, 100);
  const color = value >= max ? '#dc2626' : value >= danger ? '#f59e0b' : '#8b5cf6';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 6, background: '#f5f3ff', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 4, transition: 'width 0.4s' }} />
      </div>
      <span style={{ fontSize: 11, fontWeight: 700, color, minWidth: 44 }}>
        {Number(value).toFixed(1)}h
      </span>
    </div>
  );
};

const ViolationBadge = ({ count }) => {
  if (count === 0) return <span style={{ fontSize: 12, color: '#16a34a', fontWeight: 600 }}>✓ Compliant</span>;
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, background: '#fef2f2', color: '#dc2626',
      border: '1px solid #fecaca', borderRadius: 12, padding: '2px 8px'
    }}>
      {count} violation{count !== 1 ? 's' : ''}
    </span>
  );
};

const ActionBtn = ({ label, icon: Icon, onClick, variant = 'ghost', disabled }) => (
  <button
    className={`logi-btn logi-btn-${variant} logi-btn-sm`}
    onClick={onClick}
    disabled={disabled}
    style={{ gap: 4, display: 'inline-flex', alignItems: 'center' }}
  >
    <Icon size={12} />
    {label}
  </button>
);

const DriverRow = ({ driver, onAction }) => {
  const [expanded, setExpanded] = useState(false);
  const [summary, setSummary] = useState(null);
  const [compliance, setCompliance] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState(null);

  const loadDetail = useCallback(async () => {
    if (loadingDetail) return;
    setLoadingDetail(true);
    try {
      const [s, c] = await Promise.all([
        apiService.getDriverWeeklySummary(driver.id),
        apiService.getDriverComplianceReport(driver.id),
      ]);
      setSummary(s);
      setCompliance(c);
    } catch {
      // show nothing rather than crashing the row
    } finally {
      setLoadingDetail(false);
    }
  }, [driver.id, loadingDetail]);

  const handleExpand = () => {
    if (!expanded) loadDetail();
    setExpanded(e => !e);
  };

  const act = async (fn, label) => {
    setActionLoading(true);
    setActionError(null);
    try {
      await fn();
      onAction();
      if (expanded) loadDetail();
    } catch (err) {
      setActionError(err.message || `${label} failed`);
    } finally {
      setActionLoading(false);
    }
  };

  const onDuty = driver.is_on_duty;
  const statusColor = onDuty ? '#16a34a' : '#6b7280';

  return (
    <>
      <tr style={{ cursor: 'pointer', background: expanded ? '#f5f3ff' : undefined }}>
        <td onClick={handleExpand}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 30, height: 30, borderRadius: '50%', background: onDuty ? '#dcfce7' : '#f3f4f6',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
            }}>
              <User size={14} color={statusColor} />
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{driver.first_name} {driver.last_name}</div>
              <div style={{ fontSize: 11, color: '#9ca3af' }}>{driver.license_number}</div>
            </div>
          </div>
        </td>
        <td onClick={handleExpand}>
          <span className={`logi-badge ${onDuty ? 'logi-badge-in_transit' : 'logi-badge-inactive'}`}>
            {onDuty ? 'On duty' : 'Off duty'}
          </span>
        </td>
        <td onClick={handleExpand} style={{ minWidth: 140 }}>
          {summary ? (
            <HoursBar
              value={summary.summary?.totalDrivingHours || 0}
              max={RULES.MAX_WEEKLY_DRIVING_HOURS}
              danger={50}
            />
          ) : <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>}
        </td>
        <td onClick={handleExpand}>
          {compliance ? (
            <ViolationBadge count={compliance.summary?.violations || 0} />
          ) : <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>}
        </td>
        <td>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {!onDuty ? (
              <ActionBtn
                label="Clock In"
                icon={LogIn}
                variant="primary"
                disabled={actionLoading}
                onClick={() => act(() => apiService.clockInDriver(driver.id), 'Clock in')}
              />
            ) : (
              <>
                <ActionBtn
                  label="Break"
                  icon={Coffee}
                  disabled={actionLoading}
                  onClick={() => act(() => apiService.startDriverBreak(driver.id), 'Break')}
                />
                <ActionBtn
                  label="Clock Out"
                  icon={LogOut}
                  variant="danger"
                  disabled={actionLoading}
                  onClick={() => act(() => apiService.clockOutDriver(driver.id), 'Clock out')}
                />
              </>
            )}
          </div>
          {actionError && (
            <div style={{ fontSize: 11, color: '#dc2626', marginTop: 4 }}>{actionError}</div>
          )}
        </td>
        <td onClick={handleExpand} style={{ width: 28 }}>
          {expanded ? <ChevronUp size={14} color="#9ca3af" /> : <ChevronDown size={14} color="#9ca3af" />}
        </td>
      </tr>

      {expanded && (
        <tr style={{ background: '#f9fafb' }}>
          <td colSpan={6} style={{ padding: '14px 20px' }}>
            {loadingDetail ? (
              <div style={{ textAlign: 'center', padding: 12, color: '#9ca3af', fontSize: 13 }}>Loading…</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                {/* Weekly summary */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                    This Week
                  </div>
                  {summary ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      {[
                        { label: 'On-Duty Hours', value: `${Number(summary.summary?.totalOnDutyHours || 0).toFixed(1)}h`, limit: `/ ${RULES.MAX_WEEKLY_DRIVING_HOURS}h` },
                        { label: 'Driving Hours', value: `${Number(summary.summary?.totalDrivingHours || 0).toFixed(1)}h`, limit: `/ ${RULES.MAX_WEEKLY_DRIVING_HOURS}h` },
                        { label: 'Break Hours', value: `${Number(summary.summary?.totalBreakHours || 0).toFixed(1)}h`, limit: null },
                        { label: 'Shifts Worked', value: summary.summary?.shiftsWorked || 0, limit: null },
                      ].map(({ label, value, limit }) => (
                        <div key={label} style={{ padding: '8px 10px', background: '#fff', borderRadius: 6, border: '1px solid #e5e7eb' }}>
                          <div style={{ fontSize: 10, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#3b1f6b', marginTop: 2 }}>
                            {value} {limit && <span style={{ fontSize: 10, color: '#9ca3af', fontWeight: 400 }}>{limit}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : <div style={{ fontSize: 13, color: '#9ca3af' }}>No data available</div>}
                </div>

                {/* Violations */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                    Compliance (7-day)
                  </div>
                  {compliance?.violations?.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {compliance.violations.map((v, i) => (
                        <div key={i} style={{
                          padding: '8px 10px', background: '#fef2f2', borderRadius: 6,
                          border: '1px solid #fecaca', display: 'flex', alignItems: 'flex-start', gap: 8
                        }}>
                          <AlertTriangle size={13} color="#dc2626" style={{ flexShrink: 0, marginTop: 1 }} />
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 600, color: '#dc2626' }}>
                              {v.type === 'daily_driving' ? 'Daily Driving Exceeded' :
                               v.type === 'daily_on_duty' ? 'Daily On-Duty Exceeded' :
                               v.type === 'weekly_driving' ? 'Weekly Driving Exceeded' : v.type}
                            </div>
                            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 1 }}>
                              {v.date} · {Number(v.actual).toFixed(1)}h of {v.limit}h limit
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', background: '#f5f3ff', borderRadius: 6 }}>
                      <CheckCircle size={14} color="#16a34a" />
                      <span style={{ fontSize: 13, color: '#16a34a', fontWeight: 600 }}>No violations in the last 7 days</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
};

const LogisticsCompliance = () => {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');

  const loadDrivers = async () => {
    try {
      const data = await apiService.getDrivers();
      setDrivers(data.drivers || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDrivers();
  }, []);

  const onDutyCount = drivers.filter(d => d.is_on_duty).length;
  const offDutyCount = drivers.length - onDutyCount;

  const filtered = drivers.filter(d => {
    if (filter === 'on_duty') return d.is_on_duty;
    if (filter === 'off_duty') return !d.is_on_duty;
    return true;
  });

  return (
    <LogisticsLayout>
      <div className="logi-page-header">
        <div>
          <div className="logi-page-title">Driver Hours</div>
          <div className="logi-page-sub">
            FMCSA compliance tracking · {onDutyCount} on duty · {offDutyCount} off duty
          </div>
        </div>
        <button className="logi-btn logi-btn-ghost" onClick={loadDrivers} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} /> Refresh
        </button>
      </div>

      {error && <div className="logi-alert logi-alert-error"><AlertCircle size={14} />{error}</div>}

      {/* FMCSA rules reference */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 24 }}>
        {[
          { icon: Clock,         label: 'Daily Driving',  value: `${RULES.MAX_DAILY_DRIVING_HOURS}h max`,  color: '#1d4ed8' },
          { icon: Clock,         label: 'Daily On-Duty',  value: `${RULES.MAX_DAILY_ON_DUTY_HOURS}h max`,  color: '#7c3aed' },
          { icon: Clock,         label: 'Weekly Driving', value: `${RULES.MAX_WEEKLY_DRIVING_HOURS}h max`, color: '#0891b2' },
          { icon: Coffee,        label: 'Mandatory Break', value: `${RULES.MIN_BREAK_DURATION_MINUTES}min min`, color: '#7c3aed' },
          { icon: AlertTriangle, label: 'Rest Period',    value: `${RULES.MIN_OFF_DUTY_HOURS}h min`,       color: '#d97706' },
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} style={{
            padding: '10px 14px', background: '#fff', borderRadius: 8,
            border: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', gap: 10
          }}>
            <div style={{ width: 32, height: 32, borderRadius: 6, background: `${color}15`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon size={15} color={color} />
            </div>
            <div>
              <div style={{ fontSize: 10, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>{value}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="logi-table-wrap">
        <div className="logi-table-header">
          <span className="logi-table-title">Driver Status</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[['all', 'All'], ['on_duty', 'On Duty'], ['off_duty', 'Off Duty']].map(([val, label]) => (
              <button
                key={val}
                className={`logi-btn logi-btn-sm ${filter === val ? 'logi-btn-primary' : 'logi-btn-ghost'}`}
                onClick={() => setFilter(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <table className="logi-table">
          <thead>
            <tr>
              <th>Driver</th>
              <th>Status</th>
              <th>Weekly Hours</th>
              <th>Compliance</th>
              <th>Actions</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="logi-loading">Loading drivers…</td></tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="logi-empty">
                  {drivers.length === 0
                    ? 'No drivers found. Add drivers in the Drivers section.'
                    : 'No drivers match the current filter.'}
                </td>
              </tr>
            ) : filtered.map(driver => (
              <DriverRow key={driver.id} driver={driver} onAction={loadDrivers} />
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 16, padding: '12px 16px', background: '#fffbeb', borderRadius: 8, border: '1px solid #fde68a', fontSize: 12, color: '#92400e' }}>
        <strong>Note:</strong> Hours data populates when drivers clock in/out using the actions above. Click any driver row to expand weekly summary and violation details.
      </div>
    </LogisticsLayout>
  );
};

export default LogisticsCompliance;
