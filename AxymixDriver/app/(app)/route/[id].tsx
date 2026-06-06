import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import MapView, { Marker, Polyline } from 'react-native-maps';
import * as Location from 'expo-location';
import { useRouteStore } from '../../../stores/routeStore';
import { driverApi } from '../../../services/api';
import { Colors } from '../../../constants/colors';
import type { Checkpoint } from '../../../types';

const STATUS_ACTIONS: Record<string, { label: string; next: string; color: string }[]> = {
  planned: [{ label: 'Start Route', next: 'in_progress', color: Colors.primary }],
  in_progress: [{ label: 'Mark Completed', next: 'completed', color: Colors.success }],
};

const CHECKPOINT_STATUS_ACTIONS = [
  { label: 'Arrived', value: 'arrived', color: Colors.warning },
  { label: 'Done', value: 'completed', color: Colors.success },
];

function CheckpointRow({
  cp,
  index,
  onUpdate,
}: {
  cp: Checkpoint;
  index: number;
  onUpdate: (id: string, status: string) => void;
}) {
  const isDone = cp.status === 'completed';
  const isArrived = cp.status === 'arrived';

  return (
    <View style={[styles.cpRow, isDone && styles.cpRowDone]}>
      <View style={[styles.cpIndex, isDone && styles.cpIndexDone]}>
        <Text style={[styles.cpIndexText, isDone && styles.cpIndexTextDone]}>
          {isDone ? '✓' : index + 1}
        </Text>
      </View>
      <View style={styles.cpBody}>
        <Text style={[styles.cpAddress, isDone && styles.cpAddressDone]} numberOfLines={2}>
          {cp.address}
        </Text>
        {cp.notes ? <Text style={styles.cpNotes}>{cp.notes}</Text> : null}
        {cp.estimated_arrival ? (
          <Text style={styles.cpEta}>
            ETA: {new Date(cp.estimated_arrival).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        ) : null}
      </View>
      {!isDone && (
        <View style={styles.cpActions}>
          {CHECKPOINT_STATUS_ACTIONS.filter((a) => {
            if (a.value === 'arrived') return cp.status === 'pending';
            if (a.value === 'completed') return cp.status === 'arrived' || cp.status === 'pending';
            return false;
          }).map((action) => (
            <TouchableOpacity
              key={action.value}
              style={[styles.cpBtn, { backgroundColor: action.color }]}
              onPress={() => onUpdate(cp.id, action.value)}
            >
              <Text style={styles.cpBtnText}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

export default function RouteDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { activeRoute, isLoading, fetchRoute, updateStatus } = useRouteStore();
  const [updating, setUpdating] = useState(false);
  const locationInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  const startLocationTracking = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;

    const sendLocation = async () => {
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        await driverApi.updateLocation(
          loc.coords.latitude,
          loc.coords.longitude,
          loc.coords.speed ?? undefined,
          loc.coords.heading ?? undefined,
        );
      } catch {}
    };

    await sendLocation();
    locationInterval.current = setInterval(sendLocation, 15000);
  };

  const stopLocationTracking = () => {
    if (locationInterval.current) {
      clearInterval(locationInterval.current);
      locationInterval.current = null;
    }
  };

  useEffect(() => {
    if (id) fetchRoute(id);
    return () => stopLocationTracking();
  }, [id]);

  useEffect(() => {
    if (activeRoute?.status === 'in_progress') {
      startLocationTracking();
    } else {
      stopLocationTracking();
    }
  }, [activeRoute?.status]);

  const handleStatusUpdate = async (next: string) => {
    Alert.alert(
      'Update Route',
      `Are you sure you want to mark this route as "${next.replace('_', ' ')}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: 'default',
          onPress: async () => {
            setUpdating(true);
            try {
              await updateStatus(id, next);
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Failed to update status');
            } finally {
              setUpdating(false);
            }
          },
        },
      ]
    );
  };

  const handleCheckpointUpdate = async (checkpointId: string, checkpointStatus: string) => {
    setUpdating(true);
    try {
      await updateStatus(id, '', checkpointId, checkpointStatus);
      await fetchRoute(id);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update checkpoint');
    } finally {
      setUpdating(false);
    }
  };

  if (isLoading || !activeRoute) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator color={Colors.primary} style={{ flex: 1 }} />
      </SafeAreaView>
    );
  }

  const route = activeRoute;
  const checkpoints = route.checkpoints ?? [];
  const actions = STATUS_ACTIONS[route.status] ?? [];

  const mapCoords = [
    { latitude: route.origin_lat, longitude: route.origin_lng },
    ...checkpoints.map((c) => ({ latitude: c.latitude, longitude: c.longitude })),
    { latitude: route.destination_lat, longitude: route.destination_lng },
  ];

  const midLat = (route.origin_lat + route.destination_lat) / 2;
  const midLng = (route.origin_lng + route.destination_lng) / 2;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{route.name}</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Map */}
        <MapView
          style={styles.map}
          initialRegion={{
            latitude: midLat,
            longitude: midLng,
            latitudeDelta: Math.abs(route.origin_lat - route.destination_lat) * 1.5 + 0.05,
            longitudeDelta: Math.abs(route.origin_lng - route.destination_lng) * 1.5 + 0.05,
          }}
        >
          <Marker coordinate={{ latitude: route.origin_lat, longitude: route.origin_lng }}
            title="Origin" pinColor="green" />
          <Marker coordinate={{ latitude: route.destination_lat, longitude: route.destination_lng }}
            title="Destination" pinColor="red" />
          {checkpoints.map((c, i) => (
            <Marker key={c.id}
              coordinate={{ latitude: c.latitude, longitude: c.longitude }}
              title={`Stop ${i + 1}`} pinColor="orange" />
          ))}
          <Polyline coordinates={mapCoords} strokeColor={Colors.primary} strokeWidth={3} />
        </MapView>

        {/* Route info */}
        <View style={styles.section}>
          <View style={styles.infoGrid}>
            <View style={styles.infoCell}>
              <Text style={styles.infoCellLabel}>Distance</Text>
              <Text style={styles.infoCellValue}>{route.distance_km != null ? (+route.distance_km).toFixed(1) : '—'} km</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.infoCellLabel}>Est. Duration</Text>
              <Text style={styles.infoCellValue}>{route.estimated_duration_minutes ?? '—'} min</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.infoCellLabel}>Vehicle</Text>
              <Text style={styles.infoCellValue} numberOfLines={1}>{route.vehicle_name}</Text>
            </View>
            <View style={styles.infoCell}>
              <Text style={styles.infoCellLabel}>Priority</Text>
              <Text style={[styles.infoCellValue, { textTransform: 'capitalize' }]}>{route.priority}</Text>
            </View>
          </View>
        </View>

        {/* Checkpoints */}
        {checkpoints.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Stops ({checkpoints.length})</Text>
            {checkpoints.map((cp, i) => (
              <CheckpointRow key={cp.id} cp={cp} index={i} onUpdate={handleCheckpointUpdate} />
            ))}
          </View>
        )}

        {/* Status actions */}
        {actions.length > 0 && (
          <View style={styles.section}>
            {actions.map((action) => (
              <TouchableOpacity
                key={action.next}
                style={[styles.actionBtn, { backgroundColor: action.color }, updating && styles.actionBtnDisabled]}
                onPress={() => handleStatusUpdate(action.next)}
                disabled={updating}
              >
                {updating ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.actionBtnText}>{action.label}</Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {route.status === 'completed' && (
          <View style={[styles.section, styles.completedBanner]}>
            <Text style={styles.completedText}>✓ Route completed</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.gray50 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.navy,
  },
  backBtn: { width: 60 },
  backBtnText: { color: Colors.primary, fontSize: 15, fontWeight: '600' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: Colors.white },
  scroll: { paddingBottom: 40 },
  map: { height: 220, width: '100%' },
  section: { margin: 16, backgroundColor: Colors.white, borderRadius: 14, padding: 16, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 1 },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  infoCell: { flex: 1, minWidth: '40%' },
  infoCellLabel: { fontSize: 12, color: Colors.gray400, marginBottom: 2 },
  infoCellValue: { fontSize: 15, fontWeight: '600', color: Colors.gray900 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.gray900, marginBottom: 12 },
  cpRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: Colors.gray100 },
  cpRowDone: { opacity: 0.5 },
  cpIndex: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.primaryLight, alignItems: 'center', justifyContent: 'center' },
  cpIndexDone: { backgroundColor: Colors.successLight },
  cpIndexText: { fontSize: 13, fontWeight: '700', color: Colors.primary },
  cpIndexTextDone: { color: Colors.success },
  cpBody: { flex: 1 },
  cpAddress: { fontSize: 14, fontWeight: '600', color: Colors.gray900 },
  cpAddressDone: { textDecorationLine: 'line-through', color: Colors.gray400 },
  cpNotes: { fontSize: 12, color: Colors.gray500, marginTop: 2 },
  cpEta: { fontSize: 12, color: Colors.gray500, marginTop: 2 },
  cpActions: { gap: 4 },
  cpBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, alignItems: 'center' },
  cpBtnText: { color: Colors.white, fontSize: 12, fontWeight: '600' },
  actionBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 8 },
  actionBtnDisabled: { opacity: 0.6 },
  actionBtnText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
  completedBanner: { backgroundColor: Colors.successLight, alignItems: 'center' },
  completedText: { color: Colors.success, fontSize: 16, fontWeight: '700' },
});
