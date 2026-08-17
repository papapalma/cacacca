/**
 * PATCH /api/trainees/[id]/notification-preferences
 *
 * Update a trainee's notification preferences.
 *
 * Allows trainees to opt-in or opt-out of various notifications:
 *   - Program posting notifications
 *   - Other notification types (extensible)
 *
 * Request body:
 * { *   "notifyOnProgramPosting": false
 * }
 *
 * Response:
 * { *   "success": true,
 *   "preferences": { *     "notifyOnProgramPosting": false
 * }
 * }
 *
 * Error responses:
 * - 400: Invalid request
 * - 404: Trainee not found
 * - 500: Server error
 */

import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { logger } from '@/utils/logger';
import { requireTenantContext } from '@/middleware/tenantContext';
import { withErrorHandler } from '@/middleware/errorHandler';
import { successResponse, notFoundResponse } from '@/utils/responses';
import { handleOptionsRequest } from '@/middleware/cors';

interface UpdateNotificationPreferencesRequest { notifyOnProgramPosting?: boolean; }

export async function OPTIONS(request: NextRequest) { return handleOptionsRequest(request); }

export const PATCH = withErrorHandler(
  async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => { const { id } = await params;
    const traineeId = id;
    
    const ctxResult = requireTenantContext(request);
    if (ctxResult.error) return ctxResult.error as NextResponse;

    const context = ctxResult.context;
    const body: UpdateNotificationPreferencesRequest = await request.json();

    logger.info('[NOTIFICATION_PREFS] Updating preferences', { traineeId,
      preferences: body, });

    // Get current trainee to verify they exist and belong to tenant

const { data: trainee, error: traineeError } = await supabaseAdmin
      .from('trainees')
      .select('id, tenant_id, notify_on_program_posting')
      .eq('id', traineeId)
      .eq('tenant_id', context.tenantId)
      .single();

    if (traineeError || !trainee) { logger.warn('[NOTIFICATION_PREFS] Trainee not found', { traineeId });
      return notFoundResponse('Trainee not found'); }

    // Build update object with only provided fields

const updateData: any = { updated_at: new Date().toISOString(), };

    if (body.notifyOnProgramPosting !== undefined) { updateData.notify_on_program_posting = body.notifyOnProgramPosting; }

    // Update trainee

const { error: updateError } = await supabaseAdmin
      .from('trainees')
      .update(updateData)
      .eq('id', traineeId);

    if (updateError) { logger.error('[NOTIFICATION_PREFS] Failed to update preferences', { traineeId,
        error: updateError, });
      throw updateError; }

    logger.info('[NOTIFICATION_PREFS] Preferences updated successfully', { traineeId,
      notifyOnProgramPosting: body.notifyOnProgramPosting, });

    // Log to audit_logs

await supabaseAdmin.from('audit_logs').insert({ tenant_id: context.tenantId,
      user_id: context.userId,
      action: 'notification_preferences.updated',
      entity_type: 'trainee',
      entity_id: traineeId,
      details: { changes: body,
        previousValue: { notifyOnProgramPosting: trainee.notify_on_program_posting, },
        newValue: { notifyOnProgramPosting: body.notifyOnProgramPosting ?? trainee.notify_on_program_posting, }, }, });

    return successResponse(
      { success: true,
        preferences: { notifyOnProgramPosting: body.notifyOnProgramPosting ?? trainee.notify_on_program_posting, }, },
      'Preferences updated successfully'
    ); }
);

/**
 * GET /api/trainees/[id]/notification-preferences
 *
 * Get a trainee's current notification preferences.
 */
export const GET = withErrorHandler(
  async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => { const { id } = await params;
    const traineeId = id;
    
    const ctxResult = requireTenantContext(request);
    if (ctxResult.error) return ctxResult.error as NextResponse;

    const context = ctxResult.context;

    logger.info('[NOTIFICATION_PREFS] Fetching preferences', { traineeId });

    // Get trainee preferences

const { data: trainee, error: traineeError } = await supabaseAdmin
      .from('trainees')
      .select('id, notify_on_program_posting')
      .eq('id', traineeId)
      .eq('tenant_id', context.tenantId)
      .single();

    if (traineeError || !trainee) { logger.warn('[NOTIFICATION_PREFS] Trainee not found', { traineeId });
      return notFoundResponse('Trainee not found'); }

    return successResponse({ success: true,
      preferences: { notifyOnProgramPosting: trainee.notify_on_program_posting, }, }); }
);
