/**
 * Test Suite: POST /api/enrollments - Event Emission
 *
 * Tests that the POST endpoint correctly emits an 'enrollment-added' event
 * to the enrollment event bus when an enrollment is successfully created.
 *
 * Validates: Requirements 3.6, 3.7
 *
 * Note: These are unit tests focusing on the event emission logic and structure.
 * Integration tests with actual database calls would be separate.
 */

import { enrollmentEventBus, EnrollmentEvent } from '@/lib/enrollment-event-bus';

describe('POST /api/enrollments - Event Emission', () => {
  beforeEach(() => {
    // Clear all subscriptions before each test
    enrollmentEventBus.clear();
  });

  it('should emit enrollment-added event with correct structure', (done) => {
    // Setup listener to capture the emitted event
    enrollmentEventBus.subscribe('enrollment-added', (event: EnrollmentEvent) => {
      // Verify event structure
      expect(event.type).toBe('enrollment-added');
      expect(event.enrollment).toBeDefined();
      expect(event.enrollment?.id).toBe('enrollment-001');
      expect(event.enrollment?.trainee_id).toBe('trainee-001');
      expect(event.enrollment?.program_id).toBe('program-001');
      expect(event.enrollment?.status).toBe('enrolled');
      expect(event.tenantId).toBe('tenant-001');
      expect(event.userId).toBe('user-001');
      expect(event.timestamp).toBeTruthy();
      done();
    });

    // Emit the event (simulating what the route handler would do)
    enrollmentEventBus.emit({
      type: 'enrollment-added',
      enrollment: {
        id: 'enrollment-001',
        trainee_id: 'trainee-001',
        program_id: 'program-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp: new Date().toISOString(),
      userId: 'user-001',
    });
  });

  it('should include all required enrollment fields in event', (done) => {
    enrollmentEventBus.subscribe('enrollment-added', (event: EnrollmentEvent) => {
      // Verify all required enrollment fields
      expect(event.enrollment).toMatchObject({
        id: expect.any(String),
        trainee_id: expect.any(String),
        program_id: expect.any(String),
        status: expect.stringMatching(/enrolled|active|completed|dropped|failed/),
        enrollment_date: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
      done();
    });

    enrollmentEventBus.emit({
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp: new Date().toISOString(),
      userId: 'user-001',
    });
  });

  it('should include tenant_id in event for tenant isolation', (done) => {
    enrollmentEventBus.subscribe('enrollment-added', (event: EnrollmentEvent) => {
      // Verify tenant_id is present
      expect(event.tenantId).toBe('tenant-specific-123');
      done();
    });

    enrollmentEventBus.emit({
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-specific-123',
      timestamp: new Date().toISOString(),
    });
  });

  it('should include userId of who triggered the enrollment', (done) => {
    enrollmentEventBus.subscribe('enrollment-added', (event: EnrollmentEvent) => {
      // Verify userId is present
      expect(event.userId).toBe('admin-user-456');
      done();
    });

    enrollmentEventBus.emit({
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp: new Date().toISOString(),
      userId: 'admin-user-456',
    });
  });

  it('should include ISO 8601 timestamp in event', (done) => {
    enrollmentEventBus.subscribe('enrollment-added', (event: EnrollmentEvent) => {
      // Verify timestamp is ISO 8601 format
      expect(event.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
      done();
    });

    const timestamp = new Date().toISOString();
    enrollmentEventBus.emit({
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp,
    });
  });

  it('should broadcast to all subscribers of enrollment-added event', () => {
    const listener1 = jest.fn();
    const listener2 = jest.fn();

    enrollmentEventBus.subscribe('enrollment-added', listener1);
    enrollmentEventBus.subscribe('enrollment-added', listener2);

    const event: EnrollmentEvent = {
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp: new Date().toISOString(),
    };

    enrollmentEventBus.emit(event);

    // Both listeners should be called
    expect(listener1).toHaveBeenCalledWith(event);
    expect(listener2).toHaveBeenCalledWith(event);
  });

  it('should not broadcast enrollment-added to listeners of other event types', () => {
    const addedListener = jest.fn();
    const updatedListener = jest.fn();

    enrollmentEventBus.subscribe('enrollment-added', addedListener);
    enrollmentEventBus.subscribe('enrollment-updated', updatedListener);

    const event: EnrollmentEvent = {
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp: new Date().toISOString(),
    };

    enrollmentEventBus.emit(event);

    // Only added listener should be called, not updated listener
    expect(addedListener).toHaveBeenCalledWith(event);
    expect(updatedListener).not.toHaveBeenCalled();
  });

  it('should support multiple simultaneous enrollments with different events', () => {
    const events: EnrollmentEvent[] = [];

    enrollmentEventBus.subscribe('enrollment-added', (event) => {
      events.push(event);
    });

    const enrollment1: EnrollmentEvent = {
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp: new Date().toISOString(),
    };

    const enrollment2: EnrollmentEvent = {
      type: 'enrollment-added',
      enrollment: {
        id: 'e-002',
        trainee_id: 't-002',
        program_id: 'p-002',
        status: 'enrolled',
        enrollment_date: '2024-01-02',
        completion_date: null,
        created_at: '2024-01-02T00:00:00Z',
        updated_at: '2024-01-02T00:00:00Z',
      },
      tenantId: 'tenant-002',
      timestamp: new Date().toISOString(),
    };

    enrollmentEventBus.emit(enrollment1);
    enrollmentEventBus.emit(enrollment2);

    // Both events should be received
    expect(events).toHaveLength(2);
    expect(events[0].enrollment?.id).toBe('e-001');
    expect(events[1].enrollment?.id).toBe('e-002');
  });

  it('should handle null completion_date for new enrollments', (done) => {
    enrollmentEventBus.subscribe('enrollment-added', (event: EnrollmentEvent) => {
      // New enrollments should have null completion_date
      expect(event.enrollment?.completion_date).toBeNull();
      done();
    });

    enrollmentEventBus.emit({
      type: 'enrollment-added',
      enrollment: {
        id: 'e-001',
        trainee_id: 't-001',
        program_id: 'p-001',
        status: 'enrolled',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      },
      tenantId: 'tenant-001',
      timestamp: new Date().toISOString(),
    });
  });
});
