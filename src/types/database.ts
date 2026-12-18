export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export type UserRole = 'patient' | 'donor' | 'bank' | 'admin';
export type BankType = 'gov' | 'private';
export type Gender = 'male' | 'female' | 'other';
export type UrgencyLevel = 'critical' | 'urgent' | 'planned';
export type ReservationStatus = 'active' | 'collected' | 'expired' | 'cancelled';
export type LanguageCode = 'en' | 'hi' | 'mr';

export interface BloodBank {
  id: string;
  name: string;
  type: BankType;
  hospital: string;
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
  place_id: string;
  created_at: string;
}

export interface StockItem {
  id?: string;
  bank_id: string;
  blood_group: BloodGroup;
  units: number;
  updated_at: string;
}

export interface BankWithStock extends BloodBank {
  distance_km?: number;
  stock: Record<BloodGroup, { units: number; updated_at: string }>;
  last_updated: string;
}

export interface StockLogEntry {
  id: string;
  bank_id: string;
  blood_group: BloodGroup;
  delta: number;
  reason: string;
  actor_id?: string | null;
  created_at: string;
}

export interface DonorProfile {
  id: string;
  user_id: string;
  blood_group: BloodGroup;
  age: number;
  gender: Gender;
  weight: number;
  lat: number;
  lng: number;
  approx_area: string | null;
  last_donation_date: string | null;
  available: boolean;
  consent: boolean;
  response_count: number;
  accepted_count: number;
}

export interface Campaign {
  id: string;
  title: string;
  description: string | null;
  date: string;
  location_name: string;
  address: string;
  lat: number;
  lng: number;
  organiser: string;
  created_at: string;
}
