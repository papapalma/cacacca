/**
 * GET  /api/attendance/schedules/[id]/overrides  — list overrides for a schedule
 * POST /api/attendance/schedules/[id]/overrides  — create a date override
 *
 * A full-day-off override (is_full_day_off = true) also creates a matching
 * non_attendance_dates entry so it integrates with the existing holiday system.
 *
 * Roles: local_admin, staff_training_coordinator (read); local_admin (write)
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { requireTenantContext } from '@/middleware/tenantContext';
import { withErrorHandler } from '@/middleware/errorHandler';
import { handleOptionsRequest } from '@/middleware/cors';
import { activityLogService } from '@/services/activityLogService';
import { nonAttendanceDateService } from '@/services/nonAttendanceDateService';
import { successResponse,
  errorResponse,
  forbiddenResponse,
  notFoundResponse,
  createdResponse, } from '@/utils/responses';

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const overrideSchema = z.object({ date:                   z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date (YYYY-MM-DD)'),
  reason:                 z.string().min(1, 'Reason is required').max(255),
  is_full_day_off:        z.boolean().default(false),
  custom_morning_open:    z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  custom_morning_close:   z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  custom_afternoon_open:  z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  custom_afternoon_close: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(), }).refine(d => { if (!d.is_full_day_off && d.custom_morning_open && d.custom_morning_close) { return d.custom_morning_close > d.custom_morning_open; }
  return true; }, { message: 'custom_morning_close must be after custom_morning_open', path: ['custom_morning_close'] })
.refine(d => { if (!d.is_full_day_off && d.custom_afternoon_open && d.custom_afternoon_close) { return d.custom_afternoon_close > d.custom_afternoon_open; }
  return true; }, { message: 'custom_afternoon_close must be after custom_afternoon_open', path: ['custom_afternoon_close'] });

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

export async function OPTIONS(request: NextRequest) { return handleOptionsRequest(request); }

export const GET = withErrorHandler(async (
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) => { const { id } = await context.params;
  const ctxResult = requireTenantContext(request);
  if (ctxResult.error) return ctxResult.error as NextResponse;

  const { tenantId, role, isSuperAdmin } = ctxResult.context;

  const allowedRoles = ['local_admin', 'staff_training_coordinator'];
  if (!allowedRoles.includes(role)) { return forbiddenResponse('Insufficient permissions'); }

  // Verify schedule belongs to this tenant

let schedQuery = supabaseAdmin
    .from('attendance_schedules')
    .select('id')
    .eq('id', id);
  if (!isSuperAdmin) schedQuery = schedQuery.eq('tenant_id', tenantId);
  const { data: sched } = await schedQuery.maybeSingle();
  if (!sched) return notFoundResponse('Attendance schedule not found');

  const { data, error } = await supabaseAdmin
    .from('attendance_schedule_overrides')
    .select('*')
    .eq('schedule_id', id)
    .order('date', { ascending: true });

  if (error) throw error;

  return successResponse(data ?? []); });

export const POST = withErrorHandler(async (
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) => { const { id } = await context.params;
  const ctxResult = requireTenantContext(request);
  if (ctxResult.error) return ctxResult.error as NextResponse;

  const { tenantId, userId, role, isSuperAdmin } = ctxResult.context;

  if (role !== 'local_admin') { return forbiddenResponse('Only local_admin can create schedule overrides'); }

  // Fetch schedule — needed for program_id (for non_attendance_dates integration)

let schedQuery = supabaseAdmin
    .from('attendance_schedules')
    .select('id, program_id')
    .eq('id', id);
  if (!isSuperAdmin) schedQuery = schedQuery.eq('tenant_id', tenantId);
  const { data: schedule } = await schedQuery.maybeSingle();
  if (!schedule) return notFoundResponse('Attendance schedule not found');

  const body = await request.json();
  const validated = overrideSchema.parse(body);

  const { data: override, error } = await supabaseAdmin
    .from('attendance_schedule_overrides')
    .insert({ schedule_id:            id,
      tenant_id:              tenantId,
      date:                   validated.date,
      reason:                 validated.reason,
      is_full_day_off:        validated.is_full_day_off,
      custom_morning_open:    validated.custom_morning_open    ?? null,
      custom_morning_close:   validated.custom_morning_close   ?? null,
      custom_afternoon_open:  validated.custom_afternoon_open  ?? null,
      custom_afternoon_close: validated.custom_afternoon_close ?? null,
      created_by:             userId, })
    .select()
    .single();

  if (error) { // Unique constraint — duplicate date

if ((error as any).code === '23505') { return errorResponse(`An override for ${validated.date} already exists on this schedule`, 409); }
    throw error; }

  // If full day off — also create a non_attendance_dates entry so the
  // existing holiday exclusion logic throughout the system picks it up

if (validated.is_full_day_off) { try { await nonAttendanceDateService.createNonAttendanceDate({ date:        validated.date,
        reason:      validated.reason,
        description: `Auto-created from attendance schedule override (schedule: ${id})`,
        program_id:  schedule.program_id,
        created_by:  userId, }); } catch (nadError: any) { // If non_attendance_date already exists (unique constraint), that's fine

if (nadError?.code !== '23505') throw nadError; } }

  await activityLogService.logAction(
    userId, 'create', 'attendance_schedule_override', override.id,
    { date: validated.date, is_full_day_off: validated.is_full_day_off }
  );

  return createdResponse(override, 'Schedule override created'); });
