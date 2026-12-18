import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  fetchMumbaiBanksFromGooglePlaces,
  generateSimulatedStockAndLogs,
  getSeedCampaigns,
} from '../src/lib/mumbai-banks';
import type { BloodBank } from '../src/types/database';

loadEnv({ path: path.resolve(process.cwd(), '.env.local') });
loadEnv({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const placesApiKey = process.env.GOOGLE_PLACES_API_KEY;

if (!supabaseUrl || !serviceKey || supabaseUrl.includes('your-project-ref')) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local / environment.'
  );
  console.error('Copy .env.example to .env.local, add your Supabase credentials, and re-run.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DEMO_ACCOUNTS = [
  {
    email: 'patient@lifelink.demo',
    password: 'DemoUser@123',
    role: 'patient' as const,
    name: 'Aarav Kulkarni',
    phone: '+91-9820011101',
    language: 'en' as const,
  },
  {
    email: 'donor@lifelink.demo',
    password: 'DemoUser@123',
    role: 'donor' as const,
    name: 'Priya Deshmukh',
    phone: '+91-9820022202',
    language: 'mr' as const,
    donor: {
      blood_group: 'O+',
      age: 26,
      gender: 'female',
      weight: 56,
      lat: 19.0178,
      lng: 72.8478,
      approx_area: 'Dadar East, Mumbai',
      last_donation_date: new Date(Date.now() - 140 * 86400000).toISOString().split('T')[0],
    },
  },
  {
    email: 'donor2@lifelink.demo',
    password: 'DemoUser@123',
    role: 'donor' as const,
    name: 'Rohan Sawant',
    phone: '+91-9820022203',
    language: 'hi' as const,
    donor: {
      blood_group: 'O-',
      age: 31,
      gender: 'male',
      weight: 71,
      lat: 19.0055,
      lng: 72.8421,
      approx_area: 'Parel, Mumbai',
      last_donation_date: new Date(Date.now() - 110 * 86400000).toISOString().split('T')[0],
    },
  },
  {
    email: 'donor3@lifelink.demo',
    password: 'DemoUser@123',
    role: 'donor' as const,
    name: 'Neha Joshi',
    phone: '+91-9820022204',
    language: 'en' as const,
    donor: {
      blood_group: 'B+',
      age: 29,
      gender: 'female',
      weight: 58,
      lat: 19.0544,
      lng: 72.8402,
      approx_area: 'Bandra East, Mumbai',
      last_donation_date: new Date(Date.now() - 160 * 86400000).toISOString().split('T')[0],
    },
  },
  {
    email: 'donor4@lifelink.demo',
    password: 'DemoUser@123',
    role: 'donor' as const,
    name: 'Vikram Patil',
    phone: '+91-9820022205',
    language: 'mr' as const,
    donor: {
      blood_group: 'A+',
      age: 34,
      gender: 'male',
      weight: 74,
      lat: 19.1136,
      lng: 72.8697,
      approx_area: 'Andheri East, Mumbai',
      last_donation_date: null,
    },
  },
  {
    email: 'bank@lifelink.demo',
    password: 'DemoUser@123',
    role: 'bank' as const,
    name: 'Dr. Meera Nair (KEM Blood Bank)',
    phone: '+91-22-24107000',
    language: 'en' as const,
    bankPlaceId: 'mumbai_kem_hospital_blood_bank',
  },
  {
    email: 'admin@lifelink.demo',
    password: 'DemoUser@123',
    role: 'admin' as const,
    name: 'Pacific Coders Admin',
    phone: '+91-9820099999',
    language: 'en' as const,
  },
];

async function runSeed() {
  console.log('1. Fetching real Mumbai hospitals & blood banks...');
  const rawBanks = await fetchMumbaiBanksFromGooglePlaces(placesApiKey);
  console.log(`   Prepared ${rawBanks.length} Mumbai blood banks.`);

  const { data: upsertedBanks, error: bankError } = await supabase
    .from('blood_banks')
    .upsert(rawBanks, { onConflict: 'place_id' })
    .select('id, name, type, hospital, address, lat, lng, phone, place_id, created_at');

  if (bankError || !upsertedBanks) {
    if (bankError?.code === '42501') {
      console.error(
        '\nPermission denied on public.blood_banks. Run supabase/migrations/002_grants.sql in your Supabase SQL Editor first, then re-run npm run seed.'
      );
    }
    throw new Error(`Failed to upsert blood_banks: ${bankError?.message}`);
  }
  console.log(`   Upserted ${upsertedBanks.length} blood_banks.`);

  console.log('2. Generating simulated demo stock & 21-day stock_log...');
  const { stock, stockLogs } = generateSimulatedStockAndLogs(upsertedBanks as BloodBank[]);

  const stockRows = stock.map((s) => ({
    bank_id: s.bank_id,
    blood_group: s.blood_group,
    units: s.units,
    updated_at: s.updated_at,
  }));

  const { error: stockError } = await supabase
    .from('stock')
    .upsert(stockRows, { onConflict: 'bank_id,blood_group' });

  if (stockError) {
    throw new Error(`Failed to upsert stock: ${stockError.message}`);
  }
  console.log(`   Upserted ${stockRows.length} simulated stock rows.`);

  // Only seed historical logs if stock_log is currently empty
  const { count: existingLogCount } = await supabase
    .from('stock_log')
    .select('*', { count: 'exact', head: true });

  if (!existingLogCount || existingLogCount === 0) {
    const logRows = stockLogs.map((l) => ({
      bank_id: l.bank_id,
      blood_group: l.blood_group,
      delta: l.delta,
      reason: l.reason,
      created_at: l.created_at,
    }));

    for (let i = 0; i < logRows.length; i += 500) {
      const chunk = logRows.slice(i, i + 500);
      const { error: logErr } = await supabase.from('stock_log').insert(chunk);
      if (logErr) throw new Error(`Failed inserting stock_log chunk: ${logErr.message}`);
    }
    console.log(`   Inserted ${logRows.length} historical stock_log rows.`);
  } else {
    console.log(`   Skipping stock_log insert (${existingLogCount} rows already exist).`);
  }

  console.log('3. Seeding demo users & donors...');
  const { data: existingAuthUsers } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const kemBank = upsertedBanks.find((b) => b.type === 'gov') ?? upsertedBanks[0];

  for (const acct of DEMO_ACCOUNTS) {
    let authUser = existingAuthUsers?.users.find((u) => u.email === acct.email);
    if (!authUser) {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: acct.email,
        password: acct.password,
        email_confirm: true,
      });
      if (createErr || !created.user) {
        console.warn(`   Warning creating ${acct.email}: ${createErr?.message}`);
        continue;
      }
      authUser = created.user;
    }

    const { error: userErr } = await supabase.from('users').upsert(
      {
        id: authUser.id,
        role: acct.role,
        name: acct.name,
        phone: acct.phone,
        language: acct.language,
        bank_id: acct.role === 'bank' ? kemBank.id : null,
        is_demo: true,
      },
      { onConflict: 'id' }
    );
    if (userErr) {
      console.warn(`   Warning upserting public.users for ${acct.email}: ${userErr.message}`);
      continue;
    }

    if ('donor' in acct && acct.donor) {
      const { data: donorRow, error: donorErr } = await supabase
        .from('donors')
        .upsert(
          {
            user_id: authUser.id,
            blood_group: acct.donor.blood_group,
            age: acct.donor.age,
            gender: acct.donor.gender,
            weight: acct.donor.weight,
            lat: acct.donor.lat,
            lng: acct.donor.lng,
            approx_area: acct.donor.approx_area,
            last_donation_date: acct.donor.last_donation_date,
            available: true,
            consent: true,
            response_count: 4,
            accepted_count: 3,
          },
          { onConflict: 'user_id' }
        )
        .select('id')
        .single();

      if (donorErr) {
        console.warn(`   Warning upserting donor for ${acct.email}: ${donorErr.message}`);
      } else if (donorRow && acct.donor.last_donation_date) {
        const { count: histCount } = await supabase
          .from('donation_history')
          .select('*', { count: 'exact', head: true })
          .eq('donor_id', donorRow.id);
        if (!histCount || histCount === 0) {
          await supabase.from('donation_history').insert({
            donor_id: donorRow.id,
            bank_id: kemBank.id,
            bank_name: kemBank.name,
            donated_at: acct.donor.last_donation_date,
            units: 1,
            notes: 'Voluntary blood donation (Demo history)',
          });
        }
      }
    }
  }

  console.log('4. Seeding Mumbai blood donation campaigns...');
  const { count: campCount } = await supabase
    .from('campaigns')
    .select('*', { count: 'exact', head: true });
  if (!campCount || campCount === 0) {
    const camps = getSeedCampaigns().map((c) => ({
      title: c.title,
      description: c.description,
      date: c.date,
      location_name: c.location_name,
      address: c.address,
      lat: c.lat,
      lng: c.lng,
      organiser: c.organiser,
    }));
    const { error: campErr } = await supabase.from('campaigns').insert(camps);
    if (campErr) console.warn(`   Warning inserting campaigns: ${campErr.message}`);
    else console.log(`   Inserted ${camps.length} campaigns.`);
  }

  console.log('LifeLink Mumbai seed completed successfully!');
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
