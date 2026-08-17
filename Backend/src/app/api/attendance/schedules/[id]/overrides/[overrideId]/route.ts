/**
 * DELETE /api/attendance/schedules/[id]/overrides/[overrideId]
 *
 * Deletes a single schedule override.
 * If the override was a full-day-off, also removes the matching
 * non_attendance_dates entry that was created alongside it.
 *
 * Roles: local_admin only
 */
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireTenantContext } from '@/middleware/tenantContext';
import { withErrorHandler } from '@/middleware/errorHandler';
import { handleOptionsRequest } from '@/middleware/cors';
import { activityLogService } from '@/services/activityLogService';
import { successResponse,
  forbiddenResponse,
  notFoundResponse, } from '@/utils/responses';

export async function OPTIONS(request: NextRequest) { return handleOptionsRequest(request); }

export const DELETE = withErrorHandler(async (
  request: NextRequest,
  context: { params: Promise<{ id: string; overrideId: string }> }
) => { const { id, overrideId } = await context.params;
  const ctxResult = requireTenantContext(request);
  if (ctxResult.error) return ctxResult.error as NextResponse;

  const { tenantId, userId, role, isSuperAdmin } = ctxResult.context;

  if (role !== 'local_admin') { return forbiddenResponse('Only local_admin can delete schedule overrides'); }

  // Fetch the override — confirm it belongs to the given schedule_id

let overrideQuery = supabaseAdmin
    .from('attendance_schedule_overrides')
    .select('id, schedule_id, date, is_full_day_off, tenant_id')
    .eq('id', overrideId)
    .eq('schedule_id', id);

  if (!isSuperAdmin) { overrideQuery = overrideQuery.eq('tenant_id', tenantId); }

const { data: override, error: fetchError } = await overrideQuery.maybeSingle();
  if (fetchError) throw fetchError;
  if (!override) return notFoundResponse('Override not found');

  // Fetch schedule to get program_id (needed to remove non_attendance_dates)

const { data: schedule } = await supabaseAdmin
    .from('attendance_schedules')
    .select('program_id')
    .eq('id', id)
    .maybeSingle();

  // Delete the override

const { error: deleteError } = await supabaseAdmin
    .from('attendance_schedule_overrides')
    .delete()
    .eq('id', overrideId);

  if (deleteError) throw deleteError;

  // If this was a full-day-off override, remove the matching non_attendance_dates entry

if (override.is_full_day_off && schedule?.program_id) { const { data: nadRows } = await supabaseAdmin
      .from('non_attendance_dates')
      .select('id')
      .eq('date', override.date)
      .eq('program_id', schedule.program_id)
      .limit(1);

    if (nadRows && nadRows.length > 0) { await supabaseAdmin
        .from('non_attendance_dates')
        .delete()
        .eq('id', nadRows[0].id); } }

  await activityLogService.logAction(
    userId, 'delete', 'attendance_schedule_override', overrideId,
    { schedule_id: id, date: override.date }
  );

  return successResponse(
    { id: overrideId },
    'Override deleted'
  ); });
