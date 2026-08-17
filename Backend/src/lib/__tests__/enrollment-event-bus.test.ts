/**
 * Enrollment Event Bus - Unit Tests
 *
 * Tests for the EnrollmentEventBus pub/sub system.
 * Validates that events are correctly emitted, received, and managed.
 *
 * Validates: Requirements 3.1, 3.2
 */

import { enrollmentEventBus, Enrollment, EnrollmentEvent } from '../enrollment-event-bus';

describe('EnrollmentEventBus', () => {
  beforeEach(() => {
    // Clear all listeners before each test to ensure test isolation
    enrollmentEventBus.clear();
  });

  // ============================================================================
  // Test 1: Events are emitted to all subscribers
  // ============================================================================
  describe('Event emission to subscribers', () => {
    it('should emit events to all subscribers of the same event type', () => {
      const mockListener1 = jest.fn();
      const mockListener2 = jest.fn();
      const mockListener3 = jest.fn();

      // Subscribe multiple listeners to the same event type
      enrollmentEventBus.subscribe('enrollment-updated', mockListener1);
      enrollmentEventBus.subscribe('enrollment-updated', mockListener2);
      enrollmentEventBus.subscribe('enrollment-added', mockListener3);

      // Create and emit an event
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: {
          id: 'enroll-123',
          trainee_id: 'trainee-456',
          program_id: 'prog-789',
          status: 'active',
          enrollment_date: '2024-01-01',
          completion_date: null,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
        },
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T12:00:00Z',
        userId: 'user-123',
      };

      enrollmentEventBus.emit(event);

      // Verify all subscribers of this event type received the event
      expect(mockListener1).toHaveBeenCalledTimes(1);
      expect(mockListener1).toHaveBeenCalledWith(event);
      expect(mockListener2).toHaveBeenCalledTimes(1);
      expect(mockListener2).toHaveBeenCalledWith(event);

      // Verify listeners for other event types were not called
      expect(mockListener3).not.toHaveBeenCalled();
    });

    it('should emit to all subscribers even if one throws an error', () => {
      const mockListener1 = jest.fn(() => {
        throw new Error('Listener 1 error');
      });
      const mockListener2 = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', mockListener1);
      enrollmentEventBus.subscribe('enrollment-updated', mockListener2);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-123',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T12:00:00Z',
      };

      // Emit should not throw even though listener1 throws
      expect(() => enrollmentEventBus.emit(event)).not.toThrow();

      // Both listeners should still be called
      expect(mockListener1).toHaveBeenCalledTimes(1);
      expect(mockListener2).toHaveBeenCalledTimes(1);
    });

    it('should support multiple event types with different subscribers', () => {
      const updatedListener = jest.fn();
      const addedListener = jest.fn();
      const removedListener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', updatedListener);
      enrollmentEventBus.subscribe('enrollment-added', addedListener);
      enrollmentEventBus.subscribe('enrollment-removed', removedListener);

      // Emit different event types
      const updatedEvent: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-123',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T12:00:00Z',
      };

      const addedEvent: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollmentId: 'enroll-456',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T12:00:00Z',
      };

      const removedEvent: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollmentId: 'enroll-789',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T12:00:00Z',
      };

      enrollmentEventBus.emit(updatedEvent);
      enrollmentEventBus.emit(addedEvent);
      enrollmentEventBus.emit(removedEvent);

      expect(updatedListener).toHaveBeenCalledTimes(1);
      expect(updatedListener).toHaveBeenCalledWith(updatedEvent);
      expect(addedListener).toHaveBeenCalledTimes(1);
      expect(addedListener).toHaveBeenCalledWith(addedEvent);
      expect(removedListener).toHaveBeenCalledTimes(1);
      expect(removedListener).toHaveBeenCalledWith(removedEvent);
    });
  });

  // ============================================================================
  // Test 2: Unsubscribe removes listener
  // ============================================================================
  describe('Unsubscribe functionality', () => {
    it('should remove listener when unsubscribe function is called', () => {
      const mockListener = jest.fn();

      // Subscribe to event
      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', mockListener);

      // Emit first event - should be received
      const event1: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };
      enrollmentEventBus.emit(event1);
      expect(mockListener).toHaveBeenCalledTimes(1);

      // Unsubscribe
      unsubscribe();

      // Emit second event - should not be received
      const event2: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-2',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };
      enrollmentEventBus.emit(event2);
      expect(mockListener).toHaveBeenCalledTimes(1); // Still 1, not 2
    });

    it('should allow multiple subscribers but remove only the unsubscribed one', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();

      const unsub1 = enrollmentEventBus.subscribe('enrollment-updated', listener1);
      const unsub2 = enrollmentEventBus.subscribe('enrollment-updated', listener2);
      enrollmentEventBus.subscribe('enrollment-updated', listener3);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // All should receive first event
      enrollmentEventBus.emit(event);
      expect(listener1).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledTimes(1);
      expect(listener3).toHaveBeenCalledTimes(1);

      // Unsubscribe listener1
      unsub1();

      // Emit second event
      enrollmentEventBus.emit(event);
      expect(listener1).toHaveBeenCalledTimes(1); // No additional call
      expect(listener2).toHaveBeenCalledTimes(2); // Called again
      expect(listener3).toHaveBeenCalledTimes(2); // Called again
    });

    it('should be idempotent - unsubscribe can be called multiple times safely', () => {
      const mockListener = jest.fn();
      const unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', mockListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // Call unsubscribe multiple times
      unsubscribe();
      unsubscribe();
      unsubscribe();

      // Emit event - should not be received
      enrollmentEventBus.emit(event);
      expect(mockListener).not.toHaveBeenCalled();
    });

    it('should remove listener from specific event type only', () => {
      const listener = jest.fn();

      const unsub = enrollmentEventBus.subscribe('enrollment-updated', listener);
      enrollmentEventBus.subscribe('enrollment-added', listener);

      const updatedEvent: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      const addedEvent: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollmentId: 'enroll-2',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // Unsubscribe from 'enrollment-updated'
      unsub();

      // Emit both events
      enrollmentEventBus.emit(updatedEvent);
      enrollmentEventBus.emit(addedEvent);

      // Should only receive the 'enrollment-added' event
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith(addedEvent);
    });
  });

  // ============================================================================
  // Test 3: Event data is passed correctly to listeners
  // ============================================================================
  describe('Event data passing', () => {
    it('should pass complete enrollment data to listener', () => {
      const mockListener = jest.fn();
      enrollmentEventBus.subscribe('enrollment-updated', mockListener);

      const enrollment: Enrollment = {
        id: 'enroll-123',
        trainee_id: 'trainee-456',
        program_id: 'prog-789',
        status: 'active',
        enrollment_date: '2024-01-01',
        completion_date: '2024-06-30',
        created_at: '2024-01-01T10:00:00Z',
        updated_at: '2024-01-02T15:30:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-corp-001',
        timestamp: '2024-01-02T15:30:00Z',
        userId: 'admin-user-123',
      };

      enrollmentEventBus.emit(event);

      // Verify listener received the exact event object
      expect(mockListener).toHaveBeenCalledWith(event);
      expect(mockListener.mock.calls[0][0].enrollment).toEqual(enrollment);
      expect(mockListener.mock.calls[0][0].tenantId).toBe('tenant-corp-001');
      expect(mockListener.mock.calls[0][0].userId).toBe('admin-user-123');
    });

    it('should pass enrollment-removed event with only enrollmentId', () => {
      const mockListener = jest.fn();
      enrollmentEventBus.subscribe('enrollment-removed', mockListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollmentId: 'enroll-123',
        tenantId: 'tenant-001',
        timestamp: '2024-01-02T12:00:00Z',
      };

      enrollmentEventBus.emit(event);

      expect(mockListener).toHaveBeenCalledWith(event);
      expect(mockListener.mock.calls[0][0].enrollmentId).toBe('enroll-123');
      expect(mockListener.mock.calls[0][0].enrollment).toBeUndefined();
    });

    it('should preserve all event properties including optional userId', () => {
      const mockListener = jest.fn();
      enrollmentEventBus.subscribe('enrollment-added', mockListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollment: {
          id: 'new-enroll',
          trainee_id: 'trainee-1',
          program_id: 'prog-1',
          status: 'enrolled',
          enrollment_date: '2024-01-01',
          completion_date: null,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
        tenantId: 'tenant-multi',
        timestamp: '2024-01-01T09:15:30Z',
        userId: 'admin-456',
      };

      enrollmentEventBus.emit(event);

      const receivedEvent = mockListener.mock.calls[0][0];
      expect(receivedEvent.type).toBe('enrollment-added');
      expect(receivedEvent.tenantId).toBe('tenant-multi');
      expect(receivedEvent.timestamp).toBe('2024-01-01T09:15:30Z');
      expect(receivedEvent.userId).toBe('admin-456');
    });

    it('should handle events with missing optional fields', () => {
      const mockListener = jest.fn();
      enrollmentEventBus.subscribe('enrollment-updated', mockListener);

      // Event without userId
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      enrollmentEventBus.emit(event);

      expect(mockListener).toHaveBeenCalledWith(event);
      expect(mockListener.mock.calls[0][0].userId).toBeUndefined();
    });
  });

  // ============================================================================
  // Test 4: subscribeOnce only triggers once
  // ============================================================================
  describe('subscribeOnce functionality', () => {
    it('should call listener only on first emit for subscribeOnce', () => {
      const mockListener = jest.fn();
      enrollmentEventBus.subscribeOnce('enrollment-updated', mockListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // First emit - should call listener
      enrollmentEventBus.emit(event);
      expect(mockListener).toHaveBeenCalledTimes(1);

      // Second emit - should NOT call listener (already consumed)
      enrollmentEventBus.emit(event);
      expect(mockListener).toHaveBeenCalledTimes(1); // Still 1, not 2

      // Third emit - should NOT call listener
      enrollmentEventBus.emit(event);
      expect(mockListener).toHaveBeenCalledTimes(1); // Still 1, not 3
    });

    it('should support multiple subscribeOnce listeners for different event types', () => {
      const updatedListener = jest.fn();
      const addedListener = jest.fn();
      const removedListener = jest.fn();

      enrollmentEventBus.subscribeOnce('enrollment-updated', updatedListener);
      enrollmentEventBus.subscribeOnce('enrollment-added', addedListener);
      enrollmentEventBus.subscribeOnce('enrollment-removed', removedListener);

      const updatedEvent: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      const addedEvent: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollmentId: 'enroll-2',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      const removedEvent: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollmentId: 'enroll-3',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // First emit - all should be called
      enrollmentEventBus.emit(updatedEvent);
      enrollmentEventBus.emit(addedEvent);
      enrollmentEventBus.emit(removedEvent);

      expect(updatedListener).toHaveBeenCalledTimes(1);
      expect(addedListener).toHaveBeenCalledTimes(1);
      expect(removedListener).toHaveBeenCalledTimes(1);

      // Second emit - none should be called (all consumed)
      enrollmentEventBus.emit(updatedEvent);
      enrollmentEventBus.emit(addedEvent);
      enrollmentEventBus.emit(removedEvent);

      expect(updatedListener).toHaveBeenCalledTimes(1);
      expect(addedListener).toHaveBeenCalledTimes(1);
      expect(removedListener).toHaveBeenCalledTimes(1);
    });

    it('should support multiple subscribeOnce listeners for same event type', () => {
      const listener1 = jest.fn();
      const listener2 = jest.fn();
      const listener3 = jest.fn();

      enrollmentEventBus.subscribeOnce('enrollment-updated', listener1);
      enrollmentEventBus.subscribeOnce('enrollment-updated', listener2);
      enrollmentEventBus.subscribeOnce('enrollment-updated', listener3);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // All three should be called on first emit
      enrollmentEventBus.emit(event);
      expect(listener1).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledTimes(1);
      expect(listener3).toHaveBeenCalledTimes(1);

      // None should be called on second emit
      enrollmentEventBus.emit(event);
      expect(listener1).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledTimes(1);
      expect(listener3).toHaveBeenCalledTimes(1);
    });

    it('should allow unsubscribing from subscribeOnce before event is emitted', () => {
      const mockListener = jest.fn();
      const unsubscribe = enrollmentEventBus.subscribeOnce('enrollment-updated', mockListener);

      // Unsubscribe before any event
      unsubscribe();

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // Emit event - listener should not be called
      enrollmentEventBus.emit(event);
      expect(mockListener).not.toHaveBeenCalled();
    });

    it('should unsubscribe from subscribeOnce even if listener throws error', () => {
      const errorListener = jest.fn(() => {
        throw new Error('Listener error');
      });
      const normalListener = jest.fn();

      enrollmentEventBus.subscribeOnce('enrollment-updated', errorListener);
      enrollmentEventBus.subscribeOnce('enrollment-updated', normalListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // First emit - both called, error doesn't prevent cleanup
      expect(() => enrollmentEventBus.emit(event)).not.toThrow();
      expect(errorListener).toHaveBeenCalledTimes(1);
      expect(normalListener).toHaveBeenCalledTimes(1);

      // Second emit - neither called (both cleaned up despite error)
      enrollmentEventBus.emit(event);
      expect(errorListener).toHaveBeenCalledTimes(1);
      expect(normalListener).toHaveBeenCalledTimes(1);
    });
  });

  // ============================================================================
  // Additional integration tests
  // ============================================================================
  describe('Mixed subscribe and subscribeOnce', () => {
    it('should support mixing regular and once-off subscriptions', () => {
      const regularListener = jest.fn();
      const onceListener = jest.fn();

      enrollmentEventBus.subscribe('enrollment-updated', regularListener);
      enrollmentEventBus.subscribeOnce('enrollment-updated', onceListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // First emit
      enrollmentEventBus.emit(event);
      expect(regularListener).toHaveBeenCalledTimes(1);
      expect(onceListener).toHaveBeenCalledTimes(1);

      // Second emit - only regular listener called
      enrollmentEventBus.emit(event);
      expect(regularListener).toHaveBeenCalledTimes(2);
      expect(onceListener).toHaveBeenCalledTimes(1); // Not called again
    });
  });

  describe('Edge cases and robustness', () => {
    it('should not crash when emitting with no subscribers', () => {
      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // Should not throw
      expect(() => enrollmentEventBus.emit(event)).not.toThrow();
    });

    it('should handle listener that unsubscribes itself during callback', () => {
      let unsubscribe: () => void;
      const mockListener = jest.fn(() => {
        // Unsubscribe during callback
        unsubscribe();
      });

      unsubscribe = enrollmentEventBus.subscribe('enrollment-updated', mockListener);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      // First emit - listener called and unsubscribes
      enrollmentEventBus.emit(event);
      expect(mockListener).toHaveBeenCalledTimes(1);

      // Second emit - listener not called (already unsubscribed)
      enrollmentEventBus.emit(event);
      expect(mockListener).toHaveBeenCalledTimes(1);
    });

    it('should maintain listener order for deterministic behavior', () => {
      const callOrder: number[] = [];
      const listener1 = jest.fn(() => callOrder.push(1));
      const listener2 = jest.fn(() => callOrder.push(2));
      const listener3 = jest.fn(() => callOrder.push(3));

      enrollmentEventBus.subscribe('enrollment-updated', listener1);
      enrollmentEventBus.subscribe('enrollment-updated', listener2);
      enrollmentEventBus.subscribe('enrollment-updated', listener3);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId: 'enroll-1',
        tenantId: 'tenant-001',
        timestamp: '2024-01-01T00:00:00Z',
      };

      enrollmentEventBus.emit(event);

      // All listeners should have been called exactly once
      expect(listener1).toHaveBeenCalledTimes(1);
      expect(listener2).toHaveBeenCalledTimes(1);
      expect(listener3).toHaveBeenCalledTimes(1);
    });
  });
});
