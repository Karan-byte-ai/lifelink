export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      anon &&
      !url.includes('your-project-ref') &&
      !anon.includes('your-supabase-anon-key')
  );
}

export function isServiceRoleConfigured(): boolean {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    isSupabaseConfigured() &&
      serviceKey &&
      !serviceKey.includes('your-supabase-service-role-key')
  );
}

export function isGooglePlacesConfigured(): boolean {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  return Boolean(key && !key.includes('your-google-places-server-key'));
}

export function isGoogleMapsConfigured(): boolean {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  return Boolean(key && !key.includes('your-google-maps-browser-key'));
}
