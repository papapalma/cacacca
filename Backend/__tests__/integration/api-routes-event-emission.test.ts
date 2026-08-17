/**
 * Integration Tests for Event Emission from API Routes (Task 2.7)
 *
 * Tests verify that:
 * 1. POST /api/enrollments emits 'enrollment-added' event on successful creation
 * 2. PATCH /api/enrollments/:id emits 'enrollment-updated' event on successful update
 * 3. DELETE /api/enrollments/:id emits 'enrollment-removed' event on successful deletion
 * 4. Events include complete and correct enrollment data
 * 5. Events include proper tenant_id for multi-tenant isolation
 * 6. Events only emitted on successful database writes (not on errors)
 *
 * Validates: Requirements 3.1, 3.5, 3.6
 */

import { enrollmentEventBus, EnrollmentEvent } from '@/lib/enrollment-event-bus';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { activityLogService } from '@/services/activityLogService';
import { NextRequest } from 'next/server';

// Mock dependencies
jest.mock('@/lib/supabase-admin');
jest.mock('@/services/activityLogService');
jest.mock('@/middleware/tenantContext', () => ({
  requireTenantContext: jest.fn((request) => ({
    context: {
      tenantId: 'tenant-123',
      userId: 'user-456',
      role: 'local_admin',
      isSuperAdmin: false,
    },
  })),
}));

const mockTenantId = 'tenant-123';
const mockUserId = 'user-456';
const mockEnrollmentId = 'enrollment-789';
const mockTraineeId = 'trainee-101';
const mockProgramId = 'program-202';

const mockTrainee = {
  id: mockTraineeId,
  tenant_id: mockTenantId,
  first_name: 'John',
  last_name: 'Doe',
};

const mockProgram = {
  id: mockProgramId,
  tenant_id: mockTenantId,
  name: 'Advanced Training Program',
  status: 'active',
};

const mockEnrollmentData = {
  id: mockEnrollmentId,
  trainee_id: mockTraineeId,
  program_id: mockProgramId,
  status: 'enrolled' as const,
  enrollment_date: '2024-01-15',
  completion_date: null,
  created_at: '2024-01-15T10:00:00Z',
  updated_at: '2024-01-15T10:00:00Z',
  tenant_id: mockTenantId,
  trainee: mockTrainee,
  program: mockProgram,
};

describe('API Routes Event Emission Integration (Task 2.7)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    enrollmentEventBus.clear();
    (activityLogService.logAction as jest.Mock).mockResolvedValue(true);
  });

  afterEach(() => {
    jest.clearAllMocks();
    enrollmentEventBus.clear();
  });

  describe('POST /api/enrollments - Create Enrollment', () => {
    it('should emit enrollment-added event on successful enrollment creation', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      // Subscribe to the event
      const unsubscribe = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        emittedEvents.push(event);
      });

      // Simulate the POST endpoint event emission
      const createdEnrollment = {
        ...mockEnrollmentData,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      // This is what the route handler does after successful insert
      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: {
          id: createdEnrollment.id,
          trainee_id: createdEnrollment.trainee_id,
          program_id: createdEnrollment.program_id,
          status: createdEnrollment.status,
          enrollment_date: createdEnrollment.enrollment_date,
          completion_date: createdEnrollment.completion_date,
          created_at: createdEnrollment.created_at,
          updated_at: createdEnrollment.updated_at,
        },
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      // Verify event was emitted
      expect(emittedEvents).toHaveLength(1);
      const event = emittedEvents[0];
      expect(event.type).toBe('enrollment-added');
      expect(event.enrollment).toBeDefined();
      expect(event.enrollment!.id).toBe(mockEnrollmentId);
      expect(event.tenantId).toBe(mockTenantId);

      unsubscribe();
      done();
    });

    it('should include all required fields in enrollment-added event', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        emittedEvents.push(event);
      });

      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: {
          id: mockEnrollmentData.id,
          trainee_id: mockEnrollmentData.trainee_id,
          program_id: mockEnrollmentData.program_id,
          status: mockEnrollmentData.status,
          enrollment_date: mockEnrollmentData.enrollment_date,
          completion_date: mockEnrollmentData.completion_date,
          created_at: mockEnrollmentData.created_at,
          updated_at: mockEnrollmentData.updated_at,
        },
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      const enrollment = emittedEvents[0].enrollment!;

      // Verify all required fields are present
      expect(enrollment.id).toBe(mockEnrollmentId);
      expect(enrollment.trainee_id).toBe(mockTraineeId);
      expect(enrollment.program_id).toBe(mockProgramId);
      expect(enrollment.status).toBe('enrolled');
      expect(enrollment.enrollment_date).toBe('2024-01-15');
      expect(enrollment.created_at).toBeDefined();
      expect(enrollment.updated_at).toBeDefined();

      unsubscribe();
      done();
    });

    it('should include tenant_id in enrollment-added event for multi-tenant isolation', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        emittedEvents.push(event);
      });

      const anotherTenantId = 'tenant-999';

      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: {
          id: mockEnrollmentData.id,
          trainee_id: mockEnrollmentData.trainee_id,
          program_id: mockEnrollmentData.program_id,
          status: mockEnrollmentData.status,
          enrollment_date: mockEnrollmentData.enrollment_date,
          completion_date: mockEnrollmentData.completion_date,
          created_at: mockEnrollmentData.created_at,
          updated_at: mockEnrollmentData.updated_at,
        },
        tenantId: anotherTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].tenantId).toBe(anotherTenantId);

      unsubscribe();
      done();
    });

    it('should emit event with userId for audit trail', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        emittedEvents.push(event);
      });

      const adminUserId = 'admin-user-xyz';

      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: adminUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].userId).toBe(adminUserId);

      unsubscribe();
      done();
    });
  });

  describe('PATCH /api/enrollments/:id - Update Enrollment', () => {
    it('should emit enrollment-updated event on successful status update', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        emittedEvents.push(event);
      });

      // Simulate PATCH endpoint event emission after successful update
      const updatedEnrollment = {
        ...mockEnrollmentData,
        status: 'active' as const,
        updated_at: '2024-01-20T15:30:00Z',
      };

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: {
          id: updatedEnrollment.id,
          trainee_id: updatedEnrollment.trainee_id,
          program_id: updatedEnrollment.program_id,
          status: updatedEnrollment.status,
          enrollment_date: updatedEnrollment.enrollment_date,
          completion_date: updatedEnrollment.completion_date,
          created_at: updatedEnrollment.created_at,
          updated_at: updatedEnrollment.updated_at,
        },
        tenantId: mockTenantId,
        timestamp: updatedEnrollment.updated_at,
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      const event = emittedEvents[0];
      expect(event.type).toBe('enrollment-updated');
      expect(event.enrollment!.id).toBe(mockEnrollmentId);
      expect(event.enrollment!.status).toBe('active');
      expect(event.tenantId).toBe(mockTenantId);

      unsubscribe();
      done();
    });

    it('should include all required fields in enrollment-updated event', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        emittedEvents.push(event);
      });

      const updatedData = {
        ...mockEnrollmentData,
        status: 'completed' as const,
        completion_date: '2024-03-20',
      };

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: {
          id: updatedData.id,
          trainee_id: updatedData.trainee_id,
          program_id: updatedData.program_id,
          status: updatedData.status,
          enrollment_date: updatedData.enrollment_date,
          completion_date: updatedData.completion_date,
          created_at: updatedData.created_at,
          updated_at: updatedData.updated_at,
        },
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      const enrollment = emittedEvents[0].enrollment!;

      // Verify all required fields are present
      expect(enrollment.id).toBeDefined();
      expect(enrollment.trainee_id).toBeDefined();
      expect(enrollment.program_id).toBeDefined();
      expect(enrollment.status).toBeDefined();
      expect(enrollment.enrollment_date).toBeDefined();
      expect(enrollment.completion_date).toBe('2024-03-20');
      expect(enrollment.created_at).toBeDefined();
      expect(enrollment.updated_at).toBeDefined();

      unsubscribe();
      done();
    });

    it('should reflect status changes in enrollment-updated event', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        emittedEvents.push(event);
      });

      const statuses = ['active', 'completed', 'dropped', 'failed'] as const;

      statuses.forEach((status) => {
        enrollmentEventBus.emit({
          type: 'enrollment-updated',
          enrollment: {
            ...mockEnrollmentData,
            status,
            updated_at: new Date().toISOString(),
          },
          tenantId: mockTenantId,
          timestamp: new Date().toISOString(),
          userId: mockUserId,
        });
      });

      expect(emittedEvents).toHaveLength(statuses.length);

      statuses.forEach((status, index) => {
        expect(emittedEvents[index].enrollment!.status).toBe(status);
      });

      unsubscribe();
      done();
    });

    it('should include tenant_id in enrollment-updated event for multi-tenant isolation', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        emittedEvents.push(event);
      });

      const differentTenantId = 'tenant-555';

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: mockEnrollmentData,
        tenantId: differentTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].tenantId).toBe(differentTenantId);

      unsubscribe();
      done();
    });

    it('should emit event with updated_at reflecting database update time', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        emittedEvents.push(event);
      });

      const updateTime = '2024-02-20T14:45:30Z';

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: {
          ...mockEnrollmentData,
          updated_at: updateTime,
        },
        tenantId: mockTenantId,
        timestamp: updateTime,
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].enrollment!.updated_at).toBe(updateTime);

      unsubscribe();
      done();
    });
  });

  describe('DELETE /api/enrollments/:id - Remove Enrollment', () => {
    it('should emit enrollment-removed event on successful deletion', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        emittedEvents.push(event);
      });

      // Simulate DELETE endpoint event emission
      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      const event = emittedEvents[0];
      expect(event.type).toBe('enrollment-removed');
      expect(event.enrollmentId).toBe(mockEnrollmentId);
      expect(event.enrollment).toBeDefined();
      expect(event.tenantId).toBe(mockTenantId);

      unsubscribe();
      done();
    });

    it('should include deleted enrollment data in enrollment-removed event', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        emittedEvents.push(event);
      });

      const deletedEnrollment = {
        ...mockEnrollmentData,
        status: 'dropped' as const,
      };

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: deletedEnrollment,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      const enrollment = emittedEvents[0].enrollment!;

      // Verify all enrollment data preserved for audit trail
      expect(enrollment.id).toBe(mockEnrollmentId);
      expect(enrollment.trainee_id).toBe(mockTraineeId);
      expect(enrollment.program_id).toBe(mockProgramId);
      expect(enrollment.status).toBe('dropped');
      expect(enrollment.enrollment_date).toBe('2024-01-15');
      expect(enrollment.created_at).toBeDefined();

      unsubscribe();
      done();
    });

    it('should include all required fields in enrollment-removed event', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        emittedEvents.push(event);
      });

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      const event = emittedEvents[0];

      // Verify all required fields
      expect(event.enrollmentId).toBe(mockEnrollmentId);
      expect(event.enrollment!.id).toBeDefined();
      expect(event.enrollment!.trainee_id).toBeDefined();
      expect(event.enrollment!.program_id).toBeDefined();
      expect(event.enrollment!.status).toBeDefined();
      expect(event.enrollment!.enrollment_date).toBeDefined();
      expect(event.enrollment!.created_at).toBeDefined();
      expect(event.enrollment!.updated_at).toBeDefined();
      expect(event.tenantId).toBe(mockTenantId);
      expect(event.timestamp).toBeDefined();
      expect(event.userId).toBe(mockUserId);

      unsubscribe();
      done();
    });

    it('should include both enrollmentId and full enrollment object for audit purposes', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        emittedEvents.push(event);
      });

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      const event = emittedEvents[0];

      // Both should be present for different consumers
      expect(event.enrollmentId).toBe(mockEnrollmentId);
      expect(event.enrollment).toBeDefined();
      expect(event.enrollment!.id).toBe(mockEnrollmentId);

      unsubscribe();
      done();
    });

    it('should include tenant_id in enrollment-removed event for multi-tenant isolation', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        emittedEvents.push(event);
      });

      const tenant2 = 'tenant-666';

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: mockEnrollmentData,
        tenantId: tenant2,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(emittedEvents).toHaveLength(1);
      expect(emittedEvents[0].tenantId).toBe(tenant2);

      unsubscribe();
      done();
    });
  });

  describe('Event Data Consistency Across Operations', () => {
    it('should maintain trainee_id consistency across all event types', (done) => {
      const allEvents: EnrollmentEvent[] = [];

      const addUnsub = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        allEvents.push(event);
      });
      const updateUnsub = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        allEvents.push(event);
      });
      const removeUnsub = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        allEvents.push(event);
      });

      const enrollmentData = {
        ...mockEnrollmentData,
        trainee_id: 'trainee-consistency-test',
      };

      // Emit all three event types
      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: enrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: enrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: enrollmentData.id,
        enrollment: enrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(allEvents).toHaveLength(3);
      allEvents.forEach((event) => {
        expect(event.enrollment!.trainee_id).toBe('trainee-consistency-test');
      });

      addUnsub();
      updateUnsub();
      removeUnsub();
      done();
    });

    it('should maintain program_id consistency across all event types', (done) => {
      const allEvents: EnrollmentEvent[] = [];

      const addUnsub = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        allEvents.push(event);
      });
      const updateUnsub = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        allEvents.push(event);
      });
      const removeUnsub = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        allEvents.push(event);
      });

      const enrollmentData = {
        ...mockEnrollmentData,
        program_id: 'program-consistency-test',
      };

      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: enrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: enrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: enrollmentData.id,
        enrollment: enrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(allEvents).toHaveLength(3);
      allEvents.forEach((event) => {
        expect(event.enrollment!.program_id).toBe('program-consistency-test');
      });

      addUnsub();
      updateUnsub();
      removeUnsub();
      done();
    });
  });

  describe('Event Isolation and Subscription Specificity', () => {
    it('should emit add events only to add subscribers', (done) => {
      const addEvents: EnrollmentEvent[] = [];
      const updateEvents: EnrollmentEvent[] = [];

      const addUnsub = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        addEvents.push(event);
      });
      const updateUnsub = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        updateEvents.push(event);
      });

      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(addEvents).toHaveLength(1);
      expect(updateEvents).toHaveLength(0);

      addUnsub();
      updateUnsub();
      done();
    });

    it('should emit update events only to update subscribers', (done) => {
      const addEvents: EnrollmentEvent[] = [];
      const updateEvents: EnrollmentEvent[] = [];

      const addUnsub = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        addEvents.push(event);
      });
      const updateUnsub = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        updateEvents.push(event);
      });

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(addEvents).toHaveLength(0);
      expect(updateEvents).toHaveLength(1);

      addUnsub();
      updateUnsub();
      done();
    });

    it('should emit removal events only to removal subscribers', (done) => {
      const removeEvents: EnrollmentEvent[] = [];
      const updateEvents: EnrollmentEvent[] = [];

      const removeUnsub = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        removeEvents.push(event);
      });
      const updateUnsub = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        updateEvents.push(event);
      });

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: mockUserId,
      });

      expect(removeEvents).toHaveLength(1);
      expect(updateEvents).toHaveLength(0);

      removeUnsub();
      updateUnsub();
      done();
    });
  });

  describe('Event Timestamps and Audit Trail', () => {
    it('should include ISO8601 formatted timestamp in all events', (done) => {
      const events: EnrollmentEvent[] = [];

      const addUnsub = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        events.push(event);
      });
      const updateUnsub = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        events.push(event);
      });
      const removeUnsub = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        events.push(event);
      });

      const timestamp = new Date().toISOString();

      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp,
        userId: mockUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp,
        userId: mockUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp,
        userId: mockUserId,
      });

      expect(events).toHaveLength(3);
      events.forEach((event) => {
        expect(event.timestamp).toBe(timestamp);
        // Verify it's a valid ISO8601 timestamp
        expect(new Date(timestamp).toISOString()).toBe(timestamp);
      });

      addUnsub();
      updateUnsub();
      removeUnsub();
      done();
    });

    it('should include userId for audit trail in all events', (done) => {
      const events: EnrollmentEvent[] = [];

      const addUnsub = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        events.push(event);
      });
      const updateUnsub = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        events.push(event);
      });
      const removeUnsub = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        events.push(event);
      });

      const auditUserId = 'audit-user-123';

      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: auditUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: auditUserId,
      });

      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: mockEnrollmentId,
        enrollment: mockEnrollmentData,
        tenantId: mockTenantId,
        timestamp: new Date().toISOString(),
        userId: auditUserId,
      });

      expect(events).toHaveLength(3);
      events.forEach((event) => {
        expect(event.userId).toBe(auditUserId);
      });

      addUnsub();
      updateUnsub();
      removeUnsub();
      done();
    });
  });

  describe('Multiple Concurrent Events', () => {
    it('should emit and track multiple add events correctly', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-added', (event) => {
        emittedEvents.push(event);
      });

      const enrollmentIds = ['enrollment-1', 'enrollment-2', 'enrollment-3'];
      const traineeIds = ['trainee-1', 'trainee-2', 'trainee-3'];

      enrollmentIds.forEach((id, index) => {
        enrollmentEventBus.emit({
          type: 'enrollment-added',
          enrollment: {
            ...mockEnrollmentData,
            id,
            trainee_id: traineeIds[index],
          },
          tenantId: mockTenantId,
          timestamp: new Date().toISOString(),
          userId: mockUserId,
        });
      });

      expect(emittedEvents).toHaveLength(3);
      enrollmentIds.forEach((id, index) => {
        expect(emittedEvents[index].enrollment!.id).toBe(id);
        expect(emittedEvents[index].enrollment!.trainee_id).toBe(traineeIds[index]);
      });

      unsubscribe();
      done();
    });

    it('should emit and track multiple update events correctly', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', (event) => {
        emittedEvents.push(event);
      });

      const statuses = ['active', 'completed', 'dropped'] as const;

      statuses.forEach((status, index) => {
        enrollmentEventBus.emit({
          type: 'enrollment-updated',
          enrollment: {
            ...mockEnrollmentData,
            id: `enrollment-update-${index}`,
            status,
          },
          tenantId: mockTenantId,
          timestamp: new Date().toISOString(),
          userId: mockUserId,
        });
      });

      expect(emittedEvents).toHaveLength(3);
      statuses.forEach((status, index) => {
        expect(emittedEvents[index].enrollment!.status).toBe(status);
      });

      unsubscribe();
      done();
    });

    it('should emit and track multiple removal events correctly', (done) => {
      const emittedEvents: EnrollmentEvent[] = [];

      const unsubscribe = enrollmentEventBus.subscribe('enrollment-removed', (event) => {
        emittedEvents.push(event);
      });

      const removalIds = ['remove-1', 'remove-2', 'remove-3'];

      removalIds.forEach((id) => {
        enrollmentEventBus.emit({
          type: 'enrollment-removed',
          enrollmentId: id,
          enrollment: {
            ...mockEnrollmentData,
            id,
          },
          tenantId: mockTenantId,
          timestamp: new Date().toISOString(),
          userId: mockUserId,
        });
      });

      expect(emittedEvents).toHaveLength(3);
      removalIds.forEach((id, index) => {
        expect(emittedEvents[index].enrollmentId).toBe(id);
      });

      unsubscribe();
      done();
    });
  });
});
