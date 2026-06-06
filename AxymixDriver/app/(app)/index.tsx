import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/authStore';
import { useRouteStore } from '../../stores/routeStore';
import { useChatStore } from '../../stores/chatStore';
import { driverApi } from '../../services/api';
import { Colors } from '../../constants/colors';
import type { Route, HosStatus } from '../../types';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDate() {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

const HOS_META: Record<string, { label: string; color: string }> = {
  driving:  { label: 'Driving',  color: Colors.primary },
  on_duty:  { label: 'On Duty',  color: Colors.warning },
  off_duty: { label: 'Off Duty', color: Colors.gray400 },
  sleeper:  { label: 'Sleeper',  color: Colors.gray400 },
};

const PRIORITY_COLOR: Record<string, string> = {
  urgent: Colors.danger,
  high:   Colors.warning,
  normal: Colors.gray400,
  low:    Colors.gray300,
};

const STATUS_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  planned:     { bg: Colors.primaryLight, text: Colors.primaryDark, label: 'Planned' },
  in_progress: { bg: Colors.warningLight, text: Colors.warning,     label: 'In Progress' },
  completed:   { bg: Colors.successLight, text: Colors.success,     label: 'Completed' },
};

function StatCard({
  icon, label, value, highlight,
}: {
  icon: string; label: string; value: string | number; highlight?: boolean;
}) {
  return (
    <View style={[styles.statCard, highlight && styles.statCardHighlight]}>
      <Text style={styles.statIcon}>{icon}</Text>
      <Text style={[styles.statValue, highlight && styles.statValueHighlight]}>{value}</Text>
      <Text style={[styles.statLabel, highlight && styles.statLabelHighlight]}>{label}</Text>
    </View>
  );
}

function RouteRow({ route, onPress }: { route: Route; onPress: () => void }) {
  const statusStyle = STATUS_STYLE[route.status] ?? STATUS_STYLE.planned;
  const priorityColor = PRIORITY_COLOR[route.priority] ?? Colors.gray400;
  const formatTime = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <TouchableOpacity style={styles.routeRow} onPress={onPress} activeOpacity={0.82}>
      <View style={[styles.routeRowStripe, { backgroundColor: priorityColor }]} />
      <View style={styles.routeRowBody}>
        <View style={styles.routeRowTop}>
          <Text style={styles.routeRowName} numberOfLines={1}>{route.name}</Text>
          <View style={[styles.routeRowBadge, { backgroundColor: statusStyle.bg }]}>
            <Text style={[styles.routeRowBadgeText, { color: statusStyle.text }]}>
              {statusStyle.label}
            </Text>
          </View>
        </View>
        <Text style={styles.routeRowAddr} numberOfLines={1}>
          {route.origin_address} → {route.destination_address}
        </Text>
        <Text style={styles.routeRowMeta}>
          {formatTime(route.planned_start_time)}
          {route.distance_km != null ? `  ·  ${(+route.distance_km).toFixed(1)} km` : ''}
          {route.vehicle_name ? `  ·  ${route.vehicle_name}` : ''}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export default function DashboardScreen() {
  const { driver } = useAuthStore();
  const { routes, isLoading, fetchRoutes } = useRouteStore();
  const { unreadCount } = useChatStore();
  const router = useRouter();
  const [hos, setHos] = useState<HosStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    await fetchRoutes();
    try { setHos(await driverApi.getHos()); } catch {}
  }, [fetchRoutes]);

  useEffect(() => { load(); }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const activeRoute = routes.find((r) => r.status === 'in_progress') ?? null;
  const completedCount = routes.filter((r) => r.status === 'completed').length;
  const pendingRoutes = routes.filter((r) => r.status !== 'completed');
  const hosInfo = HOS_META[hos?.status ?? 'off_duty'];
  const hosRemaining = hos?.remainingDailyHours != null
    ? `${hos.remainingDailyHours.toFixed(1)}h`
    : '—';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
        }
      >
        {/* ── HERO ── */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.greeting}>{getGreeting()},</Text>
              <Text style={styles.driverName}>
                {driver?.first_name ?? 'Driver'} {driver?.last_name ?? ''} 👋
              </Text>
              <Text style={styles.dateText}>{formatDate()}</Text>
            </View>
            <View style={[styles.hosPill, { borderColor: hosInfo.color }]}>
              <View style={[styles.hosDot, { backgroundColor: hosInfo.color }]} />
              <Text style={[styles.hosPillText, { color: hosInfo.color }]}>{hosInfo.label}</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <StatCard icon="🗺️" label="Routes"    value={routes.length} />
            <StatCard icon="✅" label="Done"       value={completedCount} />
            <StatCard
              icon="🚛"
              label="Active"
              value={activeRoute ? 1 : 0}
              highlight={!!activeRoute}
            />
            <StatCard icon="⏱" label="Hrs Left"   value={hosRemaining} />
          </View>
        </View>

        {/* ── ACTIVE ROUTE CARD ── */}
        <View style={styles.cardPad}>
          {activeRoute ? (
            <TouchableOpacity
              style={styles.activeCard}
              onPress={() => router.push(`/(app)/route/${activeRoute.id}`)}
              activeOpacity={0.88}
            >
              <View style={styles.activeAccent} />
              <View style={styles.activeBody}>
                <View style={styles.activeCardTop}>
                  <View style={styles.activeBadge}>
                    <Text style={styles.activeBadgeText}>● ACTIVE NOW</Text>
                  </View>
                  <Text style={styles.activeChevron}>›</Text>
                </View>

                <Text style={styles.activeRouteName} numberOfLines={1}>
                  {activeRoute.name}
                </Text>

                <View style={styles.activeRoute}>
                  <View style={styles.activeRouteOriginDot} />
                  <Text style={styles.activeRouteAddr} numberOfLines={1}>
                    {activeRoute.origin_address}
                  </Text>
                </View>
                <View style={styles.activeRouteLine} />
                <View style={styles.activeRoute}>
                  <View style={styles.activeRouteDestDot} />
                  <Text style={styles.activeRouteAddr} numberOfLines={1}>
                    {activeRoute.destination_address}
                  </Text>
                </View>

                <View style={styles.activeCardFooter}>
                  <Text style={styles.activeCardMeta}>
                    {activeRoute.distance_km != null
                      ? `${(+activeRoute.distance_km).toFixed(1)} km`
                      : ''}
                    {activeRoute.vehicle_name ? `  ·  ${activeRoute.vehicle_name}` : ''}
                  </Text>
                  <View style={styles.continueBtn}>
                    <Text style={styles.continueBtnText}>Continue Route →</Text>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          ) : (
            <View style={styles.noActiveCard}>
              <Text style={styles.noActiveIcon}>🟢</Text>
              <Text style={styles.noActiveText}>No active route — you're all clear!</Text>
            </View>
          )}
        </View>

        {/* ── TODAY'S ROUTES ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Today's Routes</Text>
            <Text style={styles.sectionMeta}>{pendingRoutes.length} pending</Text>
          </View>

          {isLoading && routes.length === 0 ? (
            <ActivityIndicator color={Colors.primary} style={{ paddingVertical: 24 }} />
          ) : pendingRoutes.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyCardText}>All routes completed for today 🎉</Text>
            </View>
          ) : (
            pendingRoutes.map((r) => (
              <RouteRow
                key={r.id}
                route={r}
                onPress={() => router.push(`/(app)/route/${r.id}`)}
              />
            ))
          )}
        </View>

        {/* ── QUICK ACTIONS ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => router.push('/(app)/messages')}
              activeOpacity={0.8}
            >
              <Text style={styles.actionIcon}>💬</Text>
              <Text style={styles.actionLabel}>Dispatcher</Text>
              {unreadCount > 0 && (
                <View style={styles.actionBadge}>
                  <Text style={styles.actionBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => router.push('/(app)/profile')}
              activeOpacity={0.8}
            >
              <Text style={styles.actionIcon}>🕐</Text>
              <Text style={styles.actionLabel}>My HOS</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionBtn} onPress={onRefresh} activeOpacity={0.8}>
              <Text style={styles.actionIcon}>🔄</Text>
              <Text style={styles.actionLabel}>Refresh</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray50 },

  // Hero
  hero: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
  },
  greeting: { fontSize: 14, color: 'rgba(255,255,255,0.5)', marginBottom: 2 },
  driverName: { fontSize: 24, fontWeight: '800', color: Colors.white, marginBottom: 4 },
  dateText: { fontSize: 12, color: 'rgba(255,255,255,0.38)' },
  hosPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 4,
  },
  hosDot: { width: 6, height: 6, borderRadius: 3 },
  hosPillText: { fontSize: 12, fontWeight: '700' },

  // Stats
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  statCardHighlight: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  statIcon: { fontSize: 18, marginBottom: 5 },
  statValue: { fontSize: 20, fontWeight: '800', color: Colors.white, lineHeight: 24 },
  statValueHighlight: { color: Colors.navy },
  statLabel: { fontSize: 10, color: 'rgba(255,255,255,0.45)', marginTop: 3, textAlign: 'center' },
  statLabelHighlight: { color: 'rgba(10,15,28,0.65)' },

  // Active route card
  cardPad: { paddingHorizontal: 16, paddingTop: 16 },
  activeCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    flexDirection: 'row',
    shadowColor: Colors.primary,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 5,
    overflow: 'hidden',
  },
  activeAccent: { width: 5, backgroundColor: Colors.primary },
  activeBody: { flex: 1, padding: 16 },
  activeCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  activeBadge: {
    backgroundColor: Colors.primaryLight,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  activeBadgeText: { color: Colors.primaryDark, fontSize: 11, fontWeight: '700' },
  activeChevron: { color: Colors.gray400, fontSize: 24, lineHeight: 24 },
  activeRouteName: { fontSize: 18, fontWeight: '800', color: Colors.gray900, marginBottom: 12 },
  activeRoute: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  activeRouteOriginDot: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: Colors.primary, borderWidth: 2, borderColor: Colors.primaryLight,
  },
  activeRouteLine: {
    width: 2, height: 12, backgroundColor: Colors.gray200,
    marginLeft: 4, marginBottom: 4,
  },
  activeRouteDestDot: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: Colors.danger, borderWidth: 2, borderColor: Colors.dangerLight,
  },
  activeRouteAddr: { flex: 1, fontSize: 13, color: Colors.gray700 },
  activeCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
  },
  activeCardMeta: { fontSize: 12, color: Colors.gray400, flex: 1 },
  continueBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  continueBtnText: { color: Colors.navy, fontSize: 12, fontWeight: '700' },

  // No active
  noActiveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Colors.successLight,
    borderRadius: 14,
    padding: 16,
  },
  noActiveIcon: { fontSize: 20 },
  noActiveText: { fontSize: 14, color: Colors.success, fontWeight: '600' },

  // Section
  section: { paddingHorizontal: 16, marginTop: 24 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: Colors.gray900 },
  sectionMeta: { fontSize: 13, color: Colors.gray400 },
  emptyCard: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  emptyCardText: { fontSize: 14, color: Colors.gray500 },

  // Route rows
  routeRow: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    flexDirection: 'row',
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
    overflow: 'hidden',
  },
  routeRowStripe: { width: 4 },
  routeRowBody: { flex: 1, padding: 12 },
  routeRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  routeRowName: { fontSize: 15, fontWeight: '700', color: Colors.gray900, flex: 1, marginRight: 8 },
  routeRowBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 },
  routeRowBadgeText: { fontSize: 11, fontWeight: '600' },
  routeRowAddr: { fontSize: 12, color: Colors.gray500, marginBottom: 3 },
  routeRowMeta: { fontSize: 11, color: Colors.gray400 },

  // Quick actions
  actionsRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  actionBtn: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 14,
    paddingVertical: 18,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
    position: 'relative',
  },
  actionIcon: { fontSize: 26, marginBottom: 6 },
  actionLabel: { fontSize: 12, fontWeight: '600', color: Colors.gray700 },
  actionBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: Colors.danger,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  actionBadgeText: { color: Colors.white, fontSize: 10, fontWeight: '700' },
});
