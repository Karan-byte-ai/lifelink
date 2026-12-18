import type { UserRole } from '@/types/database';

export interface DemoAccountSpec {
  role: UserRole;
  label: string;
  email: string;
  password: string;
  name: string;
  phone: string;
  description: string;
  redirectTo: string;
}

export const DEMO_PASSWORD = 'DemoUser@123';

export const DEMO_ACCOUNTS: DemoAccountSpec[] = [
  {
    role: 'patient',
    label: 'Patient Demo',
    email: 'patient@lifelink.demo',
    password: DEMO_PASSWORD,
    name: 'Aarav Kulkarni',
    phone: '+91-9820011101',
    description: 'Search Mumbai blood banks, reserve units, or trigger Emergency SOS.',
    redirectTo: '/',
  },
  {
    role: 'donor',
    label: 'Donor Demo',
    email: 'donor@lifelink.demo',
    password: DEMO_PASSWORD,
    name: 'Priya Deshmukh',
    phone: '+91-9820022202',
    description: 'O+ donor in Dadar East · View eligibility, history & SOS alerts.',
    redirectTo: '/donor/dashboard',
  },
  {
    role: 'bank',
    label: 'Blood Bank Staff Demo',
    email: 'bank@lifelink.demo',
    password: DEMO_PASSWORD,
    name: 'Dr. Meera Nair (KEM Blood Bank)',
    phone: '+91-22-24107000',
    description: 'Manage KEM Hospital Blood Bank stock, logs & reservations.',
    redirectTo: '/bank',
  },
  {
    role: 'admin',
    label: 'Admin Demo',
    email: 'admin@lifelink.demo',
    password: DEMO_PASSWORD,
    name: 'Pacific Coders Admin',
    phone: '+91-9820099999',
    description: 'Create Mumbai donation campaigns & monitor platform operations.',
    redirectTo: '/',
  },
];
