/**
 * Tests for Enrollment Event Bus
 *
 * Validates: Requirements 3.1, 3.2
 *
 * Test scenarios:
 * - Event emission and subscriber notification
 * - Multiple listeners per event type
 * - Subscribe and unsubscribe functionality
 * - subscribeOnce for one-time listeners
 * - Error handling in listeners
 * - Memory cleanup on unsubscribe
 */

import {
  enrollmentEventBus,
  EnrollmentEvent,
  Enrollment,
} from './enrollment-event-bus';

describe('EnrollmentEventBus', () => {
  // Reset bus before each test
  beforeEach(() => {
    enrollmentEventBus.clear();
  });

  // ========================================================================
  // Test: Basic Event Emission
  // ========================================================================

  describe('emit and subscribe', () => {
    it('should call subscriber when event is emitted', (done) => {
      const listener = jest.fn((event: EnrollmentEvent) => {
        expect(event.type).toBe('enrollment-updated');
        expect(event.enrollment?.id).toBe('enrollment-123');
        done();
      });

      enrollmentEventBus.subscribe('enrollment-updated', listener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment('enrollment-123'),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
        userId: 'user-1',
      };

      enrollmentEventBus.emit(event);
    });

    it('should call multiple listeners for same event type', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', listener1);
      enrollmentEventBus.subscribe('enrollment-updated', listener2);
      enrollmentEventBus.subscribe('enrollment-updated', listener3);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      expect(listener1).toHaveBeenCalledWith(event);
      expect(listener2).toHaveBeenCalledWith(event);
      expect(listener3).toHaveBeenCalledWith(event);
    });

    it('should not call listeners for different event types', () => {
      const updatedListener = jest.fn();
      const addedListener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', updatedListener);
      enrollmentEventBus.subscribe('enrollment-added', addedListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      expect(updatedListener).toHaveBeenCalledWith(event);
      expect(addedListener).not.toHaveBeenCalled();
    });
  });

  // ========================================================================
  // Test: Unsubscribe Functionality
  // ========================================================================

  describe('unsubscribe', () => {
    it('should remove listener when unsubscribe is called', () => {
      const listener = jest.fn();
      const unsubscribe = enrollmentEventBus.subscribe(
        'enrollment-updated',
        listener
      );

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      // First emit should call listener
      enrollmentEventBus.emit(event);
      expect(listener).toHaveBeenCalledTimes(1);

      // Unsubscribe
      unsubscribe();

      // Second emit should not call listener
      enrollmentEventBus.emit(event);
      expect(listener).toHaveBeenCalledTimes(1); // Still 1, not 2
    });

    it('should be idempotent - safe to call multiple times', () => {
      const listener = jest.fn();
      const unsubscribe = enrollmentEventBus.subscribe(
        'enrollment-updated',
        listener
      );

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      // Call unsubscribe multiple times
      unsubscribe();
      unsubscribe();
      unsubscribe();

      // Emit should not call listener
      enrollmentEventBus.emit(event);
      expect(listener).not.toHaveBeenCalled();
    });

    it('should allow different listeners to subscribe/unsubscribe independently', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();

      const unsubscribe1 = enrollmentEventBus.subscribe(
        'enrollment-updated',
        listener1
      );
      const unsubscribe2 = enrollmentEventBus.subscribe(
        'enrollment-updated',
        listener2
      );

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      // Unsubscribe only listener1
      unsubscribe1();

      enrollmentEventBus.emit(event);

      expect(listener1).not.toHaveBeenCalled();
      expect(listener2).toHaveBeenCalledWith(event);
    });
  });

  // ========================================================================
  // Test: subscribeOnce Functionality
  // ========================================================================

  describe('subscribeOnce', () => {
    it('should call listener only once then unsubscribe automatically', () => {
      const listener = jest.fn();

      enrollmentEventBus.subscribeOnce('enrollment-updated', listener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      // First emit should call listener
      enrollmentEventBus.emit(event);
      expect(listener).toHaveBeenCalledTimes(1);

      // Second emit should not call listener (auto-unsubscribed)
      enrollmentEventBus.emit(event);
      expect(listener).toHaveBeenCalledTimes(1); // Still 1
    });

    it('should allow canceling subscribeOnce before event fires', () => {
      const listener = jest.fn();

      const unsubscribe = enrollmentEventBus.subscribeOnce(
        'enrollment-updated',
        listener
      );

      // Cancel before event fires
      unsubscribe();

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      expect(listener).not.toHaveBeenCalled();
    });

    it('should be idempotent - safe to call unsubscribe multiple times', () => {
      const listener = jest.fn();

      const unsubscribe = enrollmentEventBus.subscribeOnce(
        'enrollment-updated',
        listener
      );

      // Call unsubscribe multiple times
      unsubscribe();
      unsubscribe();
      unsubscribe();

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      expect(listener).not.toHaveBeenCalled();
    });

    it('should support multiple subscribeOnce listeners for same event', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();

      enrollmentEventBus.subscribeOnce('enrollment-updated', listener1);
      enrollmentEventBus.subscribeOnce('enrollment-updated', listener2);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      expect(listener1).toHaveBeenCalledWith(event);
      expect(listener2).toHaveBeenCalledWith(event);

      // Second emit should not call either
      enrollmentEventBus.emit(event);
      expect(listener1).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledTimes(1);
    });
  });

  // ========================================================================
  // Test: Multiple Event Types
  // ========================================================================

  describe('multiple event types', () => {
    it('should handle enrollment-added events', () => {
      const listener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-added', listener);

      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      expect(listener).toHaveBeenCalledWith(event);
    });

    it('should handle enrollment-removed events', () => {
      const listener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-removed', listener);

      const event: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollmentId: 'enrollment-123',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      expect(listener).toHaveBeenCalledWith(event);
    });

    it('should isolate listeners by event type', () => {
      const updatedListener = jest.fn();
      const addedListener = jest.fn();
      const removedListener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', updatedListener);
      enrollmentEventBus.subscribe('enrollment-added', addedListener);
      enrollmentEventBus.subscribe('enrollment-removed', removedListener);

      const updatedEvent: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(updatedEvent);

      expect(updatedListener).toHaveBeenCalledTimes(1);
      expect(addedListener).not.toHaveBeenCalled();
      expect(removedListener).not.toHaveBeenCalled();
    });
  });

  // ========================================================================
  // Test: Error Handling
  // ========================================================================

  describe('error handling', () => {
    it('should catch and log listener errors without crashing', () => {
      const errorListener = jest.fn(() => {
        throw new Error('Listener error');
      });
      const normalListener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', errorListener);
      enrollmentEventBus.subscribe('enrollment-updated', normalListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      // Should not throw
      expect(() => {
        enrollmentEventBus.emit(event);
      }).not.toThrow();

      // Error listener was called
      expect(errorListener).toHaveBeenCalledWith(event);

      // Normal listener was still called (not interrupted by error)
      expect(normalListener).toHaveBeenCalledWith(event);
    });

    it('should handle errors in subscribeOnce listeners', () => {
      const errorListener = jest.fn(() => {
        throw new Error('Listener error');
      });
      const normalListener = jest.fn();

      enrollmentEventBus.subscribeOnce('enrollment-updated', errorListener);
      enrollmentEventBus.subscribe('enrollment-updated', normalListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      // Should not throw
      expect(() => {
        enrollmentEventBus.emit(event);
      }).not.toThrow();

      // Both listeners were called
      expect(errorListener).toHaveBeenCalledWith(event);
      expect(normalListener).toHaveBeenCalledWith(event);

      // Error listener still unsubscribed (not called again)
      enrollmentEventBus.emit(event);
      expect(errorListener).toHaveBeenCalledTimes(1);
    });

    it('should continue broadcasting to other listeners if one throws', () => {
      const listeners = [
        jest.fn(() => {
          throw new Error('Error 1');
        }),
        jest.fn(),
        jest.fn(() => {
          throw new Error('Error 2');
        }),
        jest.fn(),
      ];

      listeners.forEach((listener) => {
        enrollmentEventBus.subscribe('enrollment-updated', listener);
      });

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment(),
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      // All listeners should have been called
      listeners.forEach((listener) => {
        expect(listener).toHaveBeenCalledWith(event);
      });
    });
  });

  // ========================================================================
  // Test: All Event Types
  // ========================================================================

  describe('all enrollment event types', () => {
    it('should support all three event types: updated, added, removed', () => {
      const updatedListener = jest.fn();
      const addedListener = jest.fn();
      const removedListener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', updatedListener);
      enrollmentEventBus.subscribe('enrollment-added', addedListener);
      enrollmentEventBus.subscribe('enrollment-removed', removedListener);

      const enrollment = createMockEnrollment();

      // Emit updated event
      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      });

      expect(updatedListener).toHaveBeenCalledTimes(1);
      expect(addedListener).not.toHaveBeenCalled();
      expect(removedListener).not.toHaveBeenCalled();

      // Emit added event
      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment,
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      });

      expect(updatedListener).toHaveBeenCalledTimes(1);
      expect(addedListener).toHaveBeenCalledTimes(1);
      expect(removedListener).not.toHaveBeenCalled();

      // Emit removed event
      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: 'enrollment-123',
        enrollment,
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      });

      expect(updatedListener).toHaveBeenCalledTimes(1);
      expect(addedListener).toHaveBeenCalledTimes(1);
      expect(removedListener).toHaveBeenCalledTimes(1);
    });
  });

  // ========================================================================
  // Test: Listener Count and Debugging
  // ========================================================================

  describe('listenerCount', () => {
    it('should return correct count of listeners', () => {
      expect(enrollmentEventBus.listenerCount('enrollment-updated')).toBe(0);

      const unsubscribe1 = enrollmentEventBus.subscribe(
        'enrollment-updated',
        jest.fn()
      );
      expect(enrollmentEventBus.listenerCount('enrollment-updated')).toBe(1);

      enrollmentEventBus.subscribe('enrollment-updated', jest.fn());
      expect(enrollmentEventBus.listenerCount('enrollment-updated')).toBe(2);

      unsubscribe1();
      expect(enrollmentEventBus.listenerCount('enrollment-updated')).toBe(1);
    });

    it('should include both regular and once listeners in count', () => {
      enrollmentEventBus.subscribe('enrollment-updated', jest.fn());
      enrollmentEventBus.subscribeOnce('enrollment-updated', jest.fn());

      expect(enrollmentEventBus.listenerCount('enrollment-updated')).toBe(2);
    });

    it('should maintain separate counts for different event types', () => {
      enrollmentEventBus.subscribe('enrollment-updated', jest.fn());
      enrollmentEventBus.subscribe('enrollment-updated', jest.fn());
      enrollmentEventBus.subscribe('enrollment-added', jest.fn());

      expect(enrollmentEventBus.listenerCount('enrollment-updated')).toBe(2);
      expect(enrollmentEventBus.listenerCount('enrollment-added')).toBe(1);
      expect(enrollmentEventBus.listenerCount('enrollment-removed')).toBe(0);
    });
  });

  // ========================================================================
  // Test: Event Data Integrity
  // ========================================================================

  describe('event data integrity', () => {
    it('should pass complete event object to listeners', () => {
      const listener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', listener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: createMockEnrollment('enroll-456'),
        tenantId: 'tenant-xyz',
        timestamp: '2024-01-15T10:30:00Z',
        userId: 'user-admin-1',
      };

      enrollmentEventBus.emit(event);

      expect(listener).toHaveBeenCalledWith(event);
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'enrollment-updated',
          tenantId: 'tenant-xyz',
          timestamp: '2024-01-15T10:30:00Z',
          userId: 'user-admin-1',
        })
      );
    });

    it('should preserve enrollment data through event emission', () => {
      const listener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-added', listener);

      const enrollment = createMockEnrollment('enroll-789');
      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollment,
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);

      const receivedEvent = listener.mock.calls[0][0];
      expect(receivedEvent.enrollment).toEqual(enrollment);
      expect(receivedEvent.enrollment?.id).toBe('enroll-789');
    });
  });
});

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create a mock enrollment for testing
 */
function createMockEnrollment(id = 'enrollment-123'): Enrollment {
  return {
    id,
    trainee_id: 'trainee-456',
    program_id: 'program-789',
    status: 'active',
    enrollment_date: '2024-01-01',
    completion_date: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}
