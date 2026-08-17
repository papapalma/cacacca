/**
 * Enrollment Event Bus - Event Logging Tests
 *
 * Tests for event emission logging functionality.
 * Validates that all enrollment events are properly logged to the audit log.
 * Requirement 9.2: Log all enrollment events emitted with event type, enrollment_id, tenant_id, timestamp, user_id
 *
 * Test Coverage:
 * - Event emission logging (all event types)
 * - Log includes all required information (event type, enrollment_id, tenant_id, timestamp, user_id)
 * - Error handling for logging failures
 * - Event source marking (API vs WebSocket)
 */

import { enrollmentEventBus, EnrollmentEvent, Enrollment } from '../enrollment-event-bus';
import * as auditLog from '../auditLog';
import { logger } from '@/utils/logger';

// Mock the audit log module
jest.mock('../auditLog');

// Mock the logger module
jest.mock('@/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('EnrollmentEventBus - Event Logging', () => {
  beforeEach(() => {
    // Clear all listeners and mocks before each test
    enrollmentEventBus.clear();
    jest.clearAllMocks();

    // Default mock to succeed
    (auditLog.writeAuditLog as jest.Mock).mockResolvedValue(undefined);
  });

  // ============================================================================
  // Test 1: Events are logged
  // ============================================================================
  describe('Event emission logging', () => {
    it('should log enrollment-updated event with required information', async () => {
      const enrollment: Enrollment = {
        id: 'enroll-123',
        trainee_id: 'trainee-456',
        program_id: 'prog-789',
        status: 'active',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-02T15:30:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T15:30:00Z',
        userId: 'admin-user-123',
      };

      // Emit event
      enrollmentEventBus.emit(event);

      // Give async logging a moment to complete
      await new Promise((resolve) => setTimeout(resolve, 50));

      // Verify audit log was called
      expect(auditLog.writeAuditLog).toHaveBeenCalled();

      // Get the call arguments
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      // Verify log includes all required information
      expect(callArgs.tenantId).toBe('tenant-001');
      expect(callArgs.userId).toBe('admin-user-123');
      expect(callArgs.action).toBe(auditLog.AuditAction.DATA_UPDATE);
      expect(callArgs.entityType).toBe('enrollment');
      expect(callArgs.entityId).toBe('enroll-123');
    });

    it('should log enrollment-added event', async () => {
      const enrollment: Enrollment = {
        id: 'new-enroll-001',
        trainee_id: 'trainee-111',
        program_id: 'prog-222',
        status: 'enrolled',
        enrollment_date: '2024-02-01',
        completion_date: null,
        created_at: '2024-02-01T10:00:00Z',
        updated_at: '2024-02-01T10:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollment,
        tenantId: 'tenant-002',
        timestamp: '2024-02-01T10:00:00Z',
        userId: 'staff-user-456',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe(auditLog.AuditAction.DATA_CREATE);
      expect(callArgs.entityId).toBe('new-enroll-001');
      expect(callArgs.tenantId).toBe('tenant-002');
    });

    it('should log enrollment-removed event', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollmentId: 'removed-enroll-789',
        tenantId: 'tenant-003',
        timestamp: '2024-02-15T14:30:00Z',
        userId: 'admin-user-789',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe(auditLog.AuditAction.DATA_DELETE);
      expect(callArgs.entityId).toBe('removed-enroll-789');
      expect(callArgs.tenantId).toBe('tenant-003');
    });

    it('should log multiple events separately', async () => {
      const enrollment1: Enrollment = {
        id: 'enroll-1',
        trainee_id: 'trainee-1',
        program_id: 'prog-1',
        status: 'active',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      const event1: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollment: enrollment1,
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'user-1',
      };

      const event2: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T00:00:00Z',
        userId: 'user-2',
      };

      enrollmentEventBus.emit(event1);
      enrollmentEventBus.emit(event2);
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Should have been called twice
      expect(auditLog.writeAuditLog).toHaveBeenCalledTimes(2);

      const call1Args = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];
      const call2Args = (auditLog.writeAuditLog as jest.Mock).mock.calls[1][0];

      expect(call1Args.action).toBe(auditLog.AuditAction.DATA_CREATE);
      expect(call2Args.action).toBe(auditLog.AuditAction.DATA_UPDATE);
    });
  });

  // ============================================================================
  // Test 2: Log includes all required information
  // ============================================================================
  describe('Log information completeness', () => {
    it('should include event type in log details', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-123',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T15:30:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      // Event type should be in details
      expect(callArgs.details.eventType).toBe('enrollment-updated');
    });

    it('should include enrollment_id in log details', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'target-enroll-456',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T15:30:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      // Entity ID should match enrollment ID
      expect(callArgs.entityId).toBe('target-enroll-456');
    });

    it('should include tenant_id in log record', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollmentId: 'enroll-111',
        tenantId: 'tenant-corp-789',
        timestamp: '2024-01-02T15:30:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.tenantId).toBe('tenant-corp-789');
    });

    it('should include timestamp in log details', async () => {
      const timestamp = '2024-02-15T14:30:45Z';
      const event: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollmentId: 'enroll-222',
        tenantId: 'tenant-001',
        timestamp,
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.eventTimestamp).toBe(timestamp);
    });

    it('should include user_id in log record', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-333',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T15:30:00Z',
        userId: 'staff-admin-999',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.userId).toBe('staff-admin-999');
    });

    it('should include enrollment status in log details', async () => {
      const enrollment: Enrollment = {
        id: 'enroll-444',
        trainee_id: 'trainee-555',
        program_id: 'prog-666',
        status: 'completed',
        enrollment_date: '2023-01-01',
        completion_date: '2024-01-31',
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2024-01-31T00:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-001',
        timestamp: '2024-01-31T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.enrollmentStatus).toBe('completed');
    });

    it('should include trainee_id in log details', async () => {
      const enrollment: Enrollment = {
        id: 'enroll-777',
        trainee_id: 'specific-trainee-888',
        program_id: 'prog-999',
        status: 'active',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollment,
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.traineeId).toBe('specific-trainee-888');
    });

    it('should include programId in log details', async () => {
      const enrollment: Enrollment = {
        id: 'enroll-aaa',
        trainee_id: 'trainee-bbb',
        program_id: 'specific-program-ccc',
        status: 'active',
        enrollment_date: '2024-01-01',
        completion_date: null,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.programId).toBe('specific-program-ccc');
    });

    it('should include eventSource as "api" in log details', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-ddd',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.eventSource).toBe('api');
    });
  });

  // ============================================================================
  // Test 3: Console logging
  // ============================================================================
  describe('Console logging for real-time visibility', () => {
    it('should log event to console with required information', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-eee',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(logger.info).toHaveBeenCalled();

      const logCall = (logger.info as jest.Mock).mock.calls.find(
        (call) => call[0] === '[EnrollmentEventBus] Event emitted'
      );

      expect(logCall).toBeDefined();

      if (logCall) {
        const logData = logCall[1];
        expect(logData.eventType).toBe('enrollment-updated');
        expect(logData.enrollmentId).toBe('enroll-eee');
        expect(logData.tenantId).toBe('tenant-001');
        expect(logData.timestamp).toBe('2024-01-01T00:00:00Z');
        expect(logData.userId).toBe('admin-user-123');
      }
    });
  });

  // ============================================================================
  // Test 4: Error handling for logging failures
  // ============================================================================
  describe('Error handling for audit log failures', () => {
    it('should not throw if audit log write fails', async () => {
      // Make writeAuditLog throw an error
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Database connection failed')
      );

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-fff',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      // Should not throw
      expect(() => enrollmentEventBus.emit(event)).not.toThrow();

      // Event should still be processed (listeners should still be called)
      const listener = jest.fn();
      enrollmentEventBus.subscribe('enrollment-updated', listener);
      enrollmentEventBus.emit(event);
      expect(listener).toHaveBeenCalled();
    });

    it('should log warning if audit log write fails', async () => {
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Database write failed')
      );

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-ggg',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Should have logged a warning
      const warnCall = (logger.warn as jest.Mock).mock.calls.find(
        (call) => call[0].includes('audit log')
      );

      expect(warnCall).toBeDefined();
    });

    it('should continue event broadcasting even if logging fails', async () => {
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Audit log failed')
      );

      const listener = jest.fn();
      enrollmentEventBus.subscribe('enrollment-updated', listener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-hhh',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Listener should still have been called
      expect(listener).toHaveBeenCalledWith(event);
    });
  });

  // ============================================================================
  // Test 5: Event source marking
  // ============================================================================
  describe('Event source marking (API vs WebSocket)', () => {
    it('should mark events from API routes as eventSource=api', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollmentId: 'enroll-iii',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.eventSource).toBe('api');
    });

    it('should log event source in console logging', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-jjj',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const logCall = (logger.info as jest.Mock).mock.calls.find(
        (call) => call[0] === '[EnrollmentEventBus] Event emitted'
      );

      expect(logCall).toBeDefined();

      if (logCall) {
        expect(logCall[1].eventSource).toBe('api');
      }
    });
  });

  // ============================================================================
  // Test 6: Logging with optional fields
  // ============================================================================
  describe('Logging with optional/missing fields', () => {
    it('should handle event without userId', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-kkk',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        // No userId
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      // UserId should be undefined (not required)
      expect(callArgs.userId).toBeUndefined();
      // But logging should still work
      expect(auditLog.writeAuditLog).toHaveBeenCalled();
    });

    it('should handle event with only enrollmentId (no enrollment object)', async () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollmentId: 'enroll-lll',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 50));

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.entityId).toBe('enroll-lll');
      expect(callArgs.details.enrollmentStatus).toBeUndefined();
      expect(callArgs.details.traineeId).toBeUndefined();
      expect(callArgs.details.programId).toBeUndefined();
    });
  });

  // ============================================================================
  // Test 7: Concurrent event logging
  // ============================================================================
  describe('Concurrent event logging', () => {
    it('should handle rapid sequential events', async () => {
      const events: EnrollmentEvent[] = [
        {
          type: 'enrollment-added',
          enrollmentId: 'enroll-1',
          tenantId: 'tenant-001',
          timestamp: '2024-01-01T00:00:00Z',
          userId: 'user-1',
        },
        {
          type: 'enrollment-updated',
          enrollmentId: 'enroll-1',
          tenantId: 'tenant-001',
          timestamp: '2024-01-01T00:10:00Z',
          userId: 'user-2',
        },
        {
          type: 'enrollment-removed',
          enrollmentId: 'enroll-1',
          tenantId: 'tenant-001',
          timestamp: '2024-01-01T00:20:00Z',
          userId: 'user-3',
        },
      ];

      // Emit all events quickly
      events.forEach((event) => enrollmentEventBus.emit(event));

      await new Promise((resolve) => setTimeout(resolve, 200));

      // All three events should have been logged
      expect(auditLog.writeAuditLog).toHaveBeenCalledTimes(3);

      const call1Args = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];
      const call2Args = (auditLog.writeAuditLog as jest.Mock).mock.calls[1][0];
      const call3Args = (auditLog.writeAuditLog as jest.Mock).mock.calls[2][0];

      expect(call1Args.action).toBe(auditLog.AuditAction.DATA_CREATE);
      expect(call2Args.action).toBe(auditLog.AuditAction.DATA_UPDATE);
      expect(call3Args.action).toBe(auditLog.AuditAction.DATA_DELETE);
    });
  });
});
