import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../stores/authStore';
import { driverApi } from '../../services/api';
import { Colors } from '../../constants/colors';
import type { HosStatus } from '../../types';

const HOS_STATUS_COLORS: Record<string, { bg: string; text: string; label: string }> = {
  driving:   { bg: Colors.primaryLight, text: Colors.primary,  label: 'Driving' },
  on_duty:   { bg: Colors.warningLight, text: Colors.warning,  label: 'On Duty' },
  off_duty:  { bg: Colors.gray100,      text: Colors.gray500,  label: 'Off Duty' },
  sleeper:   { bg: Colors.gray100,      text: Colors.gray400,  label: 'Sleeper' },
};

function HoursBar({ used, max, color }: { used: number; max: number; color: string }) {
  const pct = Math.min(used / max, 1) * 100;
  const dangerZone = pct > 85;
  return (
    <View style={styles.bar}>
      <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: dangerZone ? Colors.danger : color }]} />
    </View>
  );
}

export default function ProfileScreen() {
  const { driver, logout } = useAuthStore();
  const [hos, setHos] = useState<HosStatus | null>(null);
  const [hosLoading, setHosLoading] = useState(true);
  const [clockLoading, setClockLoading] = useState(false);

  const fetchHos = useCallback(async () => {
    setHosLoading(true);
    try {
      const data = await driverApi.getHos();
      setHos(data);
    } catch {
      // leave as null — offline or error
    } finally {
      setHosLoading(false);
    }
  }, []);

  useEffect(() => { fetchHos(); }, []);

  const handleClockIn = async () => {
    setClockLoading(true);
    try {
      await driverApi.clockIn(driver?.vehicle_id ?? undefined);
      await fetchHos();
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Clock-in failed');
    } finally {
      setClockLoading(false);
    }
  };

  const handleClockOut = async () => {
    Alert.alert('Clock Out', 'Are you sure you want to clock out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clock Out',
        style: 'destructive',
        onPress: async () => {
          setClockLoading(true);
          try {
            await driverApi.clockOut();
            await fetchHos();
          } catch (err: any) {
            Alert.alert('Error', err.message || 'Clock-out failed');
          } finally {
            setClockLoading(false);
          }
        },
      },
    ]);
  };

  const confirmLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: logout },
    ]);
  };

  const hosStyle = HOS_STATUS_COLORS[hos?.status ?? 'off_duty'];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile & HOS</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={hosLoading} onRefresh={fetchHos} tintColor={Colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Driver card */}
        <View style={styles.driverCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {driver ? `${driver.first_name[0]}${driver.last_name[0]}` : '?'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.driverName}>{driver ? `${driver.first_name} ${driver.last_name}` : '—'}</Text>
            <Text style={styles.driverSub}>{driver?.email}</Text>
            <Text style={styles.driverSub}>License: {driver?.license_number}</Text>
          </View>
        </View>

        {/* Vehicle */}
        {driver?.vehicle_info && driver.vehicle_info !== 'Unassigned' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Assigned Vehicle</Text>
            <Text style={styles.vehicleInfo}>{driver.vehicle_info}</Text>
            {driver.vehicle_plate && <Text style={styles.vehiclePlate}>{driver.vehicle_plate}</Text>}
            {driver.capacity_weight && (
              <Text style={styles.vehicleMeta}>Max load: {driver.capacity_weight} kg</Text>
            )}
          </View>
        )}

        {/* HOS */}
        <View style={styles.section}>
          <View style={styles.hosTitleRow}>
            <Text style={styles.sectionTitle}>Hours of Service</Text>
            {hos && (
              <View style={[styles.hosBadge, { backgroundColor: hosStyle.bg }]}>
                <Text style={[styles.hosBadgeText, { color: hosStyle.text }]}>{hosStyle.label}</Text>
              </View>
            )}
          </View>

          {hosLoading ? (
            <ActivityIndicator color={Colors.primary} />
          ) : hos ? (
            <>
              <Text style={styles.hosLabel}>Today — Driving hours</Text>
              <HoursBar used={hos.todayDrivingHours} max={11} color={Colors.primary} />
              <Text style={styles.hosValue}>
                {hos.todayDrivingHours.toFixed(1)}h / 11h — {hos.remainingDailyHours.toFixed(1)}h remaining
              </Text>

              <Text style={[styles.hosLabel, { marginTop: 16 }]}>This week — Driving hours</Text>
              <HoursBar used={hos.weeklyDrivingHours} max={70} color={Colors.warning} />
              <Text style={styles.hosValue}>
                {hos.weeklyDrivingHours.toFixed(1)}h / 70h — {hos.remainingWeeklyHours.toFixed(1)}h remaining
              </Text>

              {!hos.canDrive && (
                <View style={styles.hosWarning}>
                  <Text style={styles.hosWarningText}>⚠️ HOS limit reached — you must rest before driving.</Text>
                </View>
              )}

              {/* Clock In / Out */}
              <View style={styles.clockRow}>
                {hos.activeSession ? (
                  <TouchableOpacity
                    style={[styles.clockBtn, styles.clockOutBtn, clockLoading && styles.btnDisabled]}
                    onPress={handleClockOut}
                    disabled={clockLoading}
                  >
                    {clockLoading ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.clockBtnText}>Clock Out</Text>}
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.clockBtn, styles.clockInBtn, clockLoading && styles.btnDisabled]}
                    onPress={handleClockIn}
                    disabled={clockLoading}
                  >
                    {clockLoading ? <ActivityIndicator color={Colors.white} /> : <Text style={styles.clockBtnText}>Clock In</Text>}
                  </TouchableOpacity>
                )}
              </View>
            </>
          ) : (
            <Text style={styles.hosUnavailable}>HOS data unavailable. Check your connection.</Text>
          )}
        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout}>
          <Text style={styles.logoutBtnText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray50 },
  header: {
    paddingHorizontal: 20, paddingVertical: 14,
    backgroundColor: Colors.navy,
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: Colors.white },
  scroll: { padding: 16, gap: 16, paddingBottom: 40 },
  driverCard: {
    backgroundColor: Colors.white, borderRadius: 14, padding: 16,
    flexDirection: 'row', alignItems: 'center', gap: 14,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  avatar: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: Colors.white, fontSize: 20, fontWeight: '700' },
  driverName: { fontSize: 18, fontWeight: '700', color: Colors.gray900 },
  driverSub: { fontSize: 13, color: Colors.gray500, marginTop: 2 },
  section: {
    backgroundColor: Colors.white, borderRadius: 14, padding: 16,
    shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 1,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.gray900, marginBottom: 12 },
  vehicleInfo: { fontSize: 15, fontWeight: '600', color: Colors.gray900 },
  vehiclePlate: { fontSize: 13, color: Colors.gray500, marginTop: 4 },
  vehicleMeta: { fontSize: 13, color: Colors.gray500, marginTop: 2 },
  hosTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  hosBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  hosBadgeText: { fontSize: 13, fontWeight: '700' },
  hosLabel: { fontSize: 13, color: Colors.gray500, marginBottom: 6 },
  bar: { height: 10, backgroundColor: Colors.gray100, borderRadius: 5, overflow: 'hidden', marginBottom: 4 },
  barFill: { height: '100%', borderRadius: 5 },
  hosValue: { fontSize: 13, color: Colors.gray700, marginBottom: 4 },
  hosWarning: { backgroundColor: Colors.dangerLight, borderRadius: 8, padding: 10, marginTop: 12 },
  hosWarningText: { color: Colors.danger, fontSize: 13, fontWeight: '600' },
  hosUnavailable: { fontSize: 14, color: Colors.gray400, textAlign: 'center', padding: 12 },
  clockRow: { marginTop: 16 },
  clockBtn: { borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  clockInBtn: { backgroundColor: Colors.success },
  clockOutBtn: { backgroundColor: Colors.danger },
  btnDisabled: { opacity: 0.5 },
  clockBtnText: { color: Colors.white, fontWeight: '700', fontSize: 15 },
  logoutBtn: {
    borderWidth: 1.5, borderColor: Colors.danger, borderRadius: 12,
    paddingVertical: 13, alignItems: 'center',
  },
  logoutBtnText: { color: Colors.danger, fontWeight: '700', fontSize: 15 },
});
