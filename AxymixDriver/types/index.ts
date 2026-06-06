export interface Driver {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  license_number: string;
  license_type: string;
  license_expiry: string;
  status: string;
  vehicle_info: string;
  vehicle_plate: string | null;
  vehicle_id: string | null;
  vehicle_status: string | null;
  capacity_weight: number | null;
  capacity_volume: number | null;
  fuel_type: string | null;
}

export interface Checkpoint {
  id: string;
  address: string;
  latitude: number;
  longitude: number;
  sequence_order: number;
  estimated_arrival: string | null;
  status: 'pending' | 'arrived' | 'completed';
  notes: string | null;
}

export interface Route {
  id: string;
  name: string;
  origin_address: string;
  origin_lat: number;
  origin_lng: number;
  destination_address: string;
  destination_lat: number;
  destination_lng: number;
  distance_km: number;
  estimated_duration_minutes: number;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled';
  planned_start_time: string | null;
  planned_end_time: string | null;
  actual_start_time: string | null;
  actual_end_time: string | null;
  vehicle_name: string;
  vehicle_plate: string | null;
  checkpoints: Checkpoint[] | null;
}

export interface Message {
  id: string;
  driver_id: string;
  route_id: string | null;
  sender_type: 'driver' | 'dispatcher';
  sender_id: string;
  sender_name: string;
  content: string;
  is_emergency: boolean;
  read_at: string | null;
  created_at: string;
}

export interface HosStatus {
  activeSession: object | null;
  status: 'off_duty' | 'on_duty' | 'driving' | 'sleeper';
  todayDrivingHours: number;
  weeklyDrivingHours: number;
  remainingDailyHours: number;
  remainingWeeklyHours: number;
  canDrive: boolean;
}
