/**
 * WebSocket Event Logger - Unit Tests
 *
 * Tests for WebSocket event logging functionality.
 * Validates that WebSocket events are properly logged with event source tracking.
 *
 * Requirement 9.1: Mark enrollment changes from API vs WebSocket
 * Requirement 9.3: Log WebSocket client connects with client_id, trainee_id, tenant_id, timestamp
 * Requirement 9.4: Log WebSocket client disconnects with client_id, trainee_id, and duration of connection
 * Requirement 9.5: Log WebSocket message validation errors with message content for debugging
 */

import {
  logWebSocketEventBroadcast,
  logWebSocketConnectionEvent,
  logWebSocketSubscriptionEvent,
  logWebSocketValidationError,
} from '../websocket-event-logger';
import * as auditLog from '../auditLog';
import { logger } from '@/utils/logger';

// Mock dependencies
jest.mock('../auditLog');
jest.mock('@/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('WebSocketEventLogger', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (auditLog.writeAuditLog as jest.Mock).mockResolvedValue(undefined);
  });

  // ============================================================================
  // Test 1: WebSocket Event Broadcast Logging
  // ============================================================================
  describe('logWebSocketEventBroadcast', () => {
    it('should log enrollment-updated event broadcast', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-updated',
        enrollmentId: 'enroll-123',
        tenantId: 'tenant-001',
        subscribedClientCount: 3,
        userId: 'admin-user-123',
        traineeId: 'trainee-456',
        programId: 'prog-789',
        enrollmentStatus: 'active',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe(auditLog.AuditAction.DATA_UPDATE);
      expect(callArgs.entityType).toBe('enrollment');
      expect(callArgs.entityId).toBe('enroll-123');
      expect(callArgs.tenantId).toBe('tenant-001');
      expect(callArgs.details.eventSource).toBe('websocket');
      expect(callArgs.details.subscribedClientCount).toBe(3);
    });

    it('should log enrollment-added event broadcast', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-added',
        enrollmentId: 'new-enroll-001',
        tenantId: 'tenant-002',
        subscribedClientCount: 1,
        userId: 'staff-456',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe(auditLog.AuditAction.DATA_CREATE);
      expect(callArgs.details.eventSource).toBe('websocket');
    });

    it('should log enrollment-removed event broadcast', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-removed',
        enrollmentId: 'removed-enroll-789',
        tenantId: 'tenant-003',
        subscribedClientCount: 2,
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe(auditLog.AuditAction.DATA_DELETE);
      expect(callArgs.details.eventSource).toBe('websocket');
    });

    it('should mark event source as websocket in details', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-updated',
        enrollmentId: 'enroll-999',
        tenantId: 'tenant-001',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.eventSource).toBe('websocket');
    });

    it('should include subscribed client count in log', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-updated',
        enrollmentId: 'enroll-aaa',
        tenantId: 'tenant-001',
        subscribedClientCount: 42,
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.subscribedClientCount).toBe(42);
    });

    it('should include context fields in log when provided', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-updated',
        enrollmentId: 'enroll-bbb',
        tenantId: 'tenant-001',
        traineeId: 'trainee-111',
        programId: 'prog-222',
        enrollmentStatus: 'completed',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.traineeId).toBe('trainee-111');
      expect(callArgs.details.programId).toBe('prog-222');
      expect(callArgs.details.enrollmentStatus).toBe('completed');
    });

    it('should log to console with required information', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-updated',
        enrollmentId: 'enroll-ccc',
        tenantId: 'tenant-001',
        subscribedClientCount: 5,
      });

      expect(logger.info).toHaveBeenCalled();
      const logCall = (logger.info as jest.Mock).mock.calls.find(
        (call) => call[0] === '[WebSocketEventLogger] WebSocket event broadcast'
      );

      expect(logCall).toBeDefined();
      if (logCall) {
        expect(logCall[1].eventType).toBe('enrollment-updated');
        expect(logCall[1].enrollmentId).toBe('enroll-ccc');
        expect(logCall[1].eventSource).toBe('websocket');
      }
    });

    it('should not throw if audit log write fails', async () => {
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Database error')
      );

      expect(() =>
        logWebSocketEventBroadcast({
          eventType: 'enrollment-updated',
          enrollmentId: 'enroll-ddd',
          tenantId: 'tenant-001',
        })
      ).not.toThrow();
    });
  });

  // ============================================================================
  // Test 2: WebSocket Connection Event Logging
  // ============================================================================
  describe('logWebSocketConnectionEvent', () => {
    it('should log client connected event', async () => {
      await logWebSocketConnectionEvent({
        eventType: 'connected',
        clientId: 'client-uuid-123',
        traineeId: 'trainee-456',
        tenantId: 'tenant-001',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe('websocket.client_connected');
      expect(callArgs.entityType).toBe('websocket_connection');
      expect(callArgs.entityId).toBe('client-uuid-123');
      expect(callArgs.tenantId).toBe('tenant-001');
      expect(callArgs.userId).toBe('trainee-456');
    });

    it('should log client disconnected event', async () => {
      await logWebSocketConnectionEvent({
        eventType: 'disconnected',
        clientId: 'client-uuid-456',
        traineeId: 'trainee-789',
        tenantId: 'tenant-002',
        connectionDurationMs: 300000,
        disconnectReason: 'client_closed',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe('websocket.client_disconnected');
      expect(callArgs.details.connectionDurationMs).toBe(300000);
      expect(callArgs.details.disconnectReason).toBe('client_closed');
    });

    it('should include client_id, trainee_id, tenant_id in connection log', async () => {
      await logWebSocketConnectionEvent({
        eventType: 'connected',
        clientId: 'specific-client-id-111',
        traineeId: 'specific-trainee-id-222',
        tenantId: 'specific-tenant-id-333',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.entityId).toBe('specific-client-id-111');
      expect(callArgs.userId).toBe('specific-trainee-id-222');
      expect(callArgs.tenantId).toBe('specific-tenant-id-333');
    });

    it('should include duration for disconnect events', async () => {
      await logWebSocketConnectionEvent({
        eventType: 'disconnected',
        clientId: 'client-aaa',
        traineeId: 'trainee-bbb',
        tenantId: 'tenant-001',
        connectionDurationMs: 600000,
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.connectionDurationMs).toBe(600000);
    });

    it('should include disconnect reason when provided', async () => {
      await logWebSocketConnectionEvent({
        eventType: 'disconnected',
        clientId: 'client-ccc',
        traineeId: 'trainee-ddd',
        tenantId: 'tenant-001',
        disconnectReason: 'network_error',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.disconnectReason).toBe('network_error');
    });

    it('should log to console with connection information', async () => {
      await logWebSocketConnectionEvent({
        eventType: 'connected',
        clientId: 'client-eee',
        traineeId: 'trainee-fff',
        tenantId: 'tenant-001',
      });

      expect(logger.info).toHaveBeenCalled();
      const logCall = (logger.info as jest.Mock).mock.calls.find(
        (call) => call[0] === '[WebSocketEventLogger] WebSocket connection event'
      );

      expect(logCall).toBeDefined();
      if (logCall) {
        expect(logCall[1].eventType).toBe('connected');
        expect(logCall[1].clientId).toBe('client-eee');
      }
    });

    it('should not throw if audit log write fails', async () => {
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Database error')
      );

      expect(() =>
        logWebSocketConnectionEvent({
          eventType: 'connected',
          clientId: 'client-ggg',
          traineeId: 'trainee-hhh',
          tenantId: 'tenant-001',
        })
      ).not.toThrow();
    });
  });

  // ============================================================================
  // Test 3: WebSocket Subscription Event Logging
  // ============================================================================
  describe('logWebSocketSubscriptionEvent', () => {
    it('should log subscription added event', async () => {
      await logWebSocketSubscriptionEvent('subscribed', {
        clientId: 'client-111',
        traineeId: 'trainee-222',
        enrollmentId: 'enroll-333',
        tenantId: 'tenant-001',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe('websocket.subscription_added');
      expect(callArgs.entityId).toBe('enroll-333');
      expect(callArgs.details.clientId).toBe('client-111');
    });

    it('should log subscription removed event', async () => {
      await logWebSocketSubscriptionEvent('unsubscribed', {
        clientId: 'client-444',
        traineeId: 'trainee-555',
        enrollmentId: 'enroll-666',
        tenantId: 'tenant-001',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe('websocket.subscription_removed');
      expect(callArgs.details.eventType).toBe('unsubscribed');
    });

    it('should include client context in subscription log', async () => {
      await logWebSocketSubscriptionEvent('subscribed', {
        clientId: 'client-context-777',
        traineeId: 'trainee-context-888',
        enrollmentId: 'enroll-context-999',
        tenantId: 'tenant-001',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.clientId).toBe('client-context-777');
      expect(callArgs.details.traineeId).toBe('trainee-context-888');
    });

    it('should not throw if audit log write fails', async () => {
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Database error')
      );

      expect(() =>
        logWebSocketSubscriptionEvent('subscribed', {
          clientId: 'client-aaa',
          traineeId: 'trainee-bbb',
          enrollmentId: 'enroll-ccc',
          tenantId: 'tenant-001',
        })
      ).not.toThrow();
    });
  });

  // ============================================================================
  // Test 4: WebSocket Validation Error Logging
  // ============================================================================
  describe('logWebSocketValidationError', () => {
    it('should log validation error with required information', async () => {
      await logWebSocketValidationError({
        clientId: 'client-ddd',
        traineeId: 'trainee-eee',
        tenantId: 'tenant-001',
        errorType: 'schema_validation_failed',
        errorMessage: 'enrollment.status is invalid',
        messageContent: '{"type":"enrollment-updated","data":{"status":"invalid"}}',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe('websocket.message_validation_failed');
      expect(callArgs.entityType).toBe('websocket_message');
      expect(callArgs.details.errorType).toBe('schema_validation_failed');
      expect(callArgs.details.errorMessage).toBe('enrollment.status is invalid');
      expect(callArgs.details.messageContent).toContain('invalid');
    });

    it('should include client context in validation error log', async () => {
      await logWebSocketValidationError({
        clientId: 'client-fff',
        traineeId: 'trainee-ggg',
        tenantId: 'tenant-001',
        errorType: 'missing_required_field',
        errorMessage: 'Field enrollment_id is required',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.clientId).toBe('client-fff');
      expect(callArgs.userId).toBe('trainee-ggg');
      expect(callArgs.tenantId).toBe('tenant-001');
    });

    it('should log validation error warning to console', async () => {
      await logWebSocketValidationError({
        clientId: 'client-hhh',
        traineeId: 'trainee-iii',
        tenantId: 'tenant-001',
        errorType: 'type_error',
        errorMessage: 'enrollment_id must be string',
      });

      expect(logger.warn).toHaveBeenCalled();
      const warnCall = (logger.warn as jest.Mock).mock.calls.find(
        (call) => call[0] === '[WebSocketEventLogger] WebSocket validation error'
      );

      expect(warnCall).toBeDefined();
      if (warnCall) {
        expect(warnCall[1].errorType).toBe('type_error');
      }
    });

    it('should handle missing optional client context', async () => {
      await logWebSocketValidationError({
        errorType: 'unknown_error',
        errorMessage: 'Unknown validation error occurred',
      });

      expect(auditLog.writeAuditLog).toHaveBeenCalled();
      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.tenantId).toBeUndefined();
      expect(callArgs.userId).toBeUndefined();
    });

    it('should not throw if audit log write fails', async () => {
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Database error')
      );

      expect(() =>
        logWebSocketValidationError({
          errorType: 'test_error',
          errorMessage: 'Test error message',
        })
      ).not.toThrow();
    });

    it('should still log to console if audit log fails', async () => {
      (auditLog.writeAuditLog as jest.Mock).mockRejectedValue(
        new Error('Database error')
      );

      await logWebSocketValidationError({
        errorType: 'fatal_error',
        errorMessage: 'Fatal validation error',
      });

      expect(logger.warn).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Test 5: Event Source Distinction (API vs WebSocket)
  // ============================================================================
  describe('Event source distinction', () => {
    it('should mark WebSocket broadcasts with eventSource=websocket', async () => {
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-updated',
        enrollmentId: 'enroll-jjj',
        tenantId: 'tenant-001',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.details.eventSource).toBe('websocket');
    });

    it('should track subscription/unsubscription events separately from broadcasts', async () => {
      await logWebSocketSubscriptionEvent('subscribed', {
        clientId: 'client-kkk',
        traineeId: 'trainee-lll',
        enrollmentId: 'enroll-mmm',
        tenantId: 'tenant-001',
      });

      const callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];

      expect(callArgs.action).toBe('websocket.subscription_added');
      expect(callArgs.details.eventType).toBe('subscribed');
    });

    it('should distinguish connection lifecycle events from broadcast events', async () => {
      // Connection event
      await logWebSocketConnectionEvent({
        eventType: 'connected',
        clientId: 'client-nnn',
        traineeId: 'trainee-ooo',
        tenantId: 'tenant-001',
      });

      let callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];
      expect(callArgs.action).toBe('websocket.client_connected');
      expect(callArgs.entityType).toBe('websocket_connection');

      jest.clearAllMocks();

      // Broadcast event
      await logWebSocketEventBroadcast({
        eventType: 'enrollment-updated',
        enrollmentId: 'enroll-ppp',
        tenantId: 'tenant-001',
      });

      callArgs = (auditLog.writeAuditLog as jest.Mock).mock.calls[0][0];
      expect(callArgs.entityType).toBe('enrollment');
      expect(callArgs.details.eventSource).toBe('websocket');
    });
  });
});
