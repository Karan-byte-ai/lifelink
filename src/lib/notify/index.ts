import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/lib/logger';

export interface NotificationChannel {
  sendSms(params: { userId: string; message: string; metadata?: Record<string, unknown> }): Promise<void>;
  placeCallFallback(params: { userId: string; message: string; metadata?: Record<string, unknown> }): Promise<void>;
}

export class MockSmsCallProvider implements NotificationChannel {
  constructor(private readonly admin: SupabaseClient) {}

  async sendSms({
    userId,
    message,
    metadata = {},
  }: {
    userId: string;
    message: string;
    metadata?: Record<string, unknown>;
  }) {
    await this.admin.from('notifications').insert({
      user_id: userId,
      type: 'sos_sms_mock',
      payload: { channel: 'sms_mock', message, ...metadata },
      read: false,
    });
    logger.info('notify.sms_mock.dispatched', { userId, ...metadata });
  }

  async placeCallFallback({
    userId,
    message,
    metadata = {},
  }: {
    userId: string;
    message: string;
    metadata?: Record<string, unknown>;
  }) {
    await this.admin.from('notifications').insert({
      user_id: userId,
      type: 'sos_call_mock',
      payload: { channel: 'voice_call_mock', message, ...metadata },
      read: false,
    });
    logger.info('notify.call_mock.dispatched', { userId, ...metadata });
  }
}

export async function dispatchSosDonorAlert(
  admin: SupabaseClient,
  params: {
    donorUserId: string;
    requestId: string;
    bloodGroup: string;
    units: number;
    hospitalName: string;
    radiusKm: number;
    approxDistanceKm: number;
    urgency: string;
  }
) {
  const notifier = new MockSmsCallProvider(admin);
  const summary = `URGENT SOS (${params.urgency.toUpperCase()}): ${params.units}u ${params.bloodGroup} needed at ${params.hospitalName} (~${params.approxDistanceKm} km away).`;

  // 1. In-app notification
  await admin.from('notifications').insert({
    user_id: params.donorUserId,
    type: 'sos_alert',
    payload: {
      request_id: params.requestId,
      blood_group: params.bloodGroup,
      units: params.units,
      hospital_name: params.hospitalName,
      radius_km: params.radiusKm,
      approx_distance_km: params.approxDistanceKm,
      urgency: params.urgency,
      message: summary,
    },
    read: false,
  });

  // 2. Mock SMS + Call fallback for critical urgency
  await notifier.sendSms({
    userId: params.donorUserId,
    message: summary,
    metadata: { request_id: params.requestId, radius_km: params.radiusKm },
  });

  if (params.urgency === 'critical') {
    await notifier.placeCallFallback({
      userId: params.donorUserId,
      message: summary,
      metadata: { request_id: params.requestId, radius_km: params.radiusKm },
    });
  }
}
