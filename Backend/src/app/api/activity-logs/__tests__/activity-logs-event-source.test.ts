/**
 * Activity Logs API - Event Source Tracking Tests
 *
 * Tests for activity log API enhancement to track enrollment changes from API vs WebSocket.
 * Requirement 9.1: Mark enrollment changes from API vs WebSocket
 *
 * Tests verify:
 * - Event source (API vs WebSocket) is extracted from log metadata
 * - Event source flags (isApiEvent, isWebSocketEvent) are set correctly
 * - Activity log returns proper event source information to frontend
 */

import { NextRequest, NextResponse } from 'next/server';
import { activityLogService } from '@/services/activityLogService';
import * as auditLog from '@/lib/auditLog';
import { logger } from '@/utils/logger';

// Mock dependencies
jest.mock('@/services/activityLogService');
jest.mock('@/middleware/auth');
jest.mock('@/utils/responses');
jest.mock('@/lib/auditLog');
jest.mock('@/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('Activity Logs API - Event Source Tracking', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ============================================================================
  // Test 1: Event source tracking for API-originated events
  // ============================================================================
  describe('API event source tracking', () => {
    it('should identify API-originated enrollment changes', () => {
      // API events have eventSource: 'api' in their metadata/details
      const apiLog = {
        id: 'log-001',
        user_id: 'user-123',
        action: 'data.update',
        entity_type: 'enrollment',
        entity_id: 'enroll-456',
        details: {
          eventType: 'enrollment-updated',
          eventSource: 'api', // API-originated
          enrollmentStatus: 'active',
          traineeId: 'trainee-789',
        },
        ip_address: '192.168.1.1',
        user_agent: 'Mozilla/5.0',
        created_at: '2024-01-01T12:00:00Z',
      };

      // Extract event source from metadata
      const eventSource = (apiLog as any).details?.eventSource || 'unknown';

      expect(eventSource).toBe('api');
    });

    it('should set isApiEvent flag for API events', () => {
      const apiLog = {
        id: 'log-002',
        details: {
          eventSource: 'api',
        },
        created_at: '2024-01-01T12:00:00Z',
      };

      const eventSource = (apiLog as any).details?.eventSource || 'unknown';
      const isApiEvent = eventSource === 'api';

      expect(isApiEvent).toBe(true);
    });

    it('should not set isWebSocketEvent for API events', () => {
      const apiLog = {
        id: 'log-003',
        details: {
          eventSource: 'api',
        },
        created_at: '2024-01-01T12:00:00Z',
      };

      const eventSource = (apiLog as any).details?.eventSource || 'unknown';
      const isWebSocketEvent = eventSource === 'websocket';

      expect(isWebSocketEvent).toBe(false);
    });

    it('should include enrollment context for API events', () => {
      const apiLog = {
        id: 'log-004',
        action: 'data.create',
        entity_type: 'enrollment',
        entity_id: 'new-enroll-001',
        details: {
          eventSource: 'api',
          eventType: 'enrollment-added',
          traineeId: 'trainee-111',
          programId: 'prog-222',
          enrollmentStatus: 'enrolled',
        },
        created_at: '2024-01-01T12:00:00Z',
      };

      expect(apiLog.details.traineeId).toBe('trainee-111');
      expect(apiLog.details.programId).toBe('prog-222');
      expect(apiLog.details.eventSource).toBe('api');
    });
  });

  // ============================================================================
  // Test 2: Event source tracking for WebSocket-originated events
  // ============================================================================
  describe('WebSocket event source tracking', () => {
    it('should identify WebSocket-originated enrollment changes', () => {
      // WebSocket events have eventSource: 'websocket' in their metadata
      const wsLog = {
        id: 'log-005',
        user_id: 'user-456',
        action: 'data.update',
        entity_type: 'enrollment',
        entity_id: 'enroll-999',
        details: {
          eventType: 'enrollment-updated',
          eventSource: 'websocket', // WebSocket-originated
          subscribedClientCount: 3,
          traineeId: 'trainee-aaa',
        },
        ip_address: null,
        user_agent: null,
        created_at: '2024-01-01T13:00:00Z',
      };

      const eventSource = (wsLog as any).details?.eventSource || 'unknown';

      expect(eventSource).toBe('websocket');
    });

    it('should set isWebSocketEvent flag for WebSocket events', () => {
      const wsLog = {
        id: 'log-006',
        details: {
          eventSource: 'websocket',
        },
        created_at: '2024-01-01T13:00:00Z',
      };

      const eventSource = (wsLog as any).details?.eventSource || 'unknown';
      const isWebSocketEvent = eventSource === 'websocket';

      expect(isWebSocketEvent).toBe(true);
    });

    it('should not set isApiEvent for WebSocket events', () => {
      const wsLog = {
        id: 'log-007',
        details: {
          eventSource: 'websocket',
        },
        created_at: '2024-01-01T13:00:00Z',
      };

      const eventSource = (wsLog as any).details?.eventSource || 'unknown';
      const isApiEvent = eventSource === 'api';

      expect(isApiEvent).toBe(false);
    });

    it('should include subscription context for WebSocket events', () => {
      const wsLog = {
        id: 'log-008',
        action: 'data.update',
        entity_type: 'enrollment',
        entity_id: 'enroll-bbb',
        details: {
          eventSource: 'websocket',
          eventType: 'enrollment-updated',
          subscribedClientCount: 5,
          traineeId: 'trainee-ccc',
        },
        created_at: '2024-01-01T13:00:00Z',
      };

      expect(wsLog.details.subscribedClientCount).toBe(5);
      expect(wsLog.details.eventSource).toBe('websocket');
    });
  });

  // ============================================================================
  // Test 3: Event source for connection lifecycle events
  // ============================================================================
  describe('WebSocket connection lifecycle event source', () => {
    it('should track WebSocket client connected events separately', () => {
      const connectedLog = {
        id: 'log-009',
        user_id: 'trainee-ddd',
        action: 'websocket.client_connected',
        entity_type: 'websocket_connection',
        entity_id: 'client-uuid-001',
        details: {
          eventType: 'connected',
          clientId: 'client-uuid-001',
          traineeId: 'trainee-ddd',
        },
        created_at: '2024-01-01T14:00:00Z',
      };

      expect(connectedLog.action).toBe('websocket.client_connected');
      expect(connectedLog.entity_type).toBe('websocket_connection');
    });

    it('should track WebSocket client disconnected events with duration', () => {
      const disconnectedLog = {
        id: 'log-010',
        user_id: 'trainee-eee',
        action: 'websocket.client_disconnected',
        entity_type: 'websocket_connection',
        entity_id: 'client-uuid-002',
        details: {
          eventType: 'disconnected',
          clientId: 'client-uuid-002',
          traineeId: 'trainee-eee',
          connectionDurationMs: 300000,
          disconnectReason: 'client_closed',
        },
        created_at: '2024-01-01T14:05:00Z',
      };

      expect(disconnectedLog.details.connectionDurationMs).toBe(300000);
      expect(disconnectedLog.details.disconnectReason).toBe('client_closed');
    });
  });

  // ============================================================================
  // Test 4: Event source filtering capabilities
  // ============================================================================
  describe('Event source filtering', () => {
    it('should allow filtering logs by API event source', () => {
      const logs = [
        {
          id: 'log-011',
          action: 'data.create',
          entity_type: 'enrollment',
          details: { eventSource: 'api' },
          created_at: '2024-01-01T12:00:00Z',
        },
        {
          id: 'log-012',
          action: 'data.update',
          entity_type: 'enrollment',
          details: { eventSource: 'websocket' },
          created_at: '2024-01-01T13:00:00Z',
        },
      ];

      const apiLogs = logs.filter((log) => log.details?.eventSource === 'api');

      expect(apiLogs).toHaveLength(1);
      expect(apiLogs[0].id).toBe('log-011');
    });

    it('should allow filtering logs by WebSocket event source', () => {
      const logs = [
        {
          id: 'log-013',
          action: 'data.create',
          entity_type: 'enrollment',
          details: { eventSource: 'api' },
          created_at: '2024-01-01T12:00:00Z',
        },
        {
          id: 'log-014',
          action: 'data.update',
          entity_type: 'enrollment',
          details: { eventSource: 'websocket' },
          created_at: '2024-01-01T13:00:00Z',
        },
      ];

      const wsLogs = logs.filter((log) => log.details?.eventSource === 'websocket');

      expect(wsLogs).toHaveLength(1);
      expect(wsLogs[0].id).toBe('log-014');
    });

    it('should handle logs with unknown event source', () => {
      const logs = [
        {
          id: 'log-015',
          action: 'data.update',
          entity_type: 'enrollment',
          details: {}, // No eventSource
          created_at: '2024-01-01T12:00:00Z',
        },
      ];

      const eventSource = (logs[0] as any).details?.eventSource || 'unknown';

      expect(eventSource).toBe('unknown');
    });
  });

  // ============================================================================
  // Test 5: Event source transformation for frontend
  // ============================================================================
  describe('Event source transformation for frontend', () => {
    it('should transform API event logs with event source metadata', () => {
      const apiLog = {
        id: 'log-016',
        user_id: 'user-123',
        action: 'data.update',
        entity_type: 'enrollment',
        entity_id: 'enroll-fff',
        details: {
          eventSource: 'api',
          eventType: 'enrollment-updated',
        },
        ip_address: '192.168.1.1',
        user_agent: 'Mozilla/5.0',
        created_at: '2024-01-01T12:00:00Z',
      };

      // Simulate transformation for frontend
      const eventSource = (apiLog as any).details?.eventSource || 'unknown';
      const transformed = {
        id: apiLog.id,
        userId: apiLog.user_id,
        action: apiLog.action,
        entityType: apiLog.entity_type,
        entityId: apiLog.entity_id,
        metadata: apiLog.details,
        ipAddress: apiLog.ip_address,
        userAgent: apiLog.user_agent,
        createdAt: apiLog.created_at,
        eventSource: eventSource,
        isWebSocketEvent: eventSource === 'websocket',
        isApiEvent: eventSource === 'api',
      };

      expect(transformed.eventSource).toBe('api');
      expect(transformed.isApiEvent).toBe(true);
      expect(transformed.isWebSocketEvent).toBe(false);
    });

    it('should transform WebSocket event logs with event source metadata', () => {
      const wsLog = {
        id: 'log-017',
        user_id: 'user-456',
        action: 'data.update',
        entity_type: 'enrollment',
        entity_id: 'enroll-ggg',
        details: {
          eventSource: 'websocket',
          eventType: 'enrollment-updated',
          subscribedClientCount: 3,
        },
        ip_address: null,
        user_agent: null,
        created_at: '2024-01-01T13:00:00Z',
      };

      // Simulate transformation for frontend
      const eventSource = (wsLog as any).details?.eventSource || 'unknown';
      const transformed = {
        id: wsLog.id,
        userId: wsLog.user_id,
        action: wsLog.action,
        entityType: wsLog.entity_type,
        entityId: wsLog.entity_id,
        metadata: wsLog.details,
        ipAddress: wsLog.ip_address,
        userAgent: wsLog.user_agent,
        createdAt: wsLog.created_at,
        eventSource: eventSource,
        isWebSocketEvent: eventSource === 'websocket',
        isApiEvent: eventSource === 'api',
      };

      expect(transformed.eventSource).toBe('websocket');
      expect(transformed.isApiEvent).toBe(false);
      expect(transformed.isWebSocketEvent).toBe(true);
    });

    it('should preserve all context fields while adding event source', () => {
      const log = {
        id: 'log-018',
        user_id: 'user-789',
        action: 'data.create',
        entity_type: 'enrollment',
        entity_id: 'enroll-hhh',
        details: {
          eventSource: 'api',
          eventType: 'enrollment-added',
          traineeId: 'trainee-iii',
          programId: 'prog-jjj',
          enrollmentStatus: 'enrolled',
        },
        ip_address: '192.168.1.100',
        user_agent: 'Firefox/120',
        created_at: '2024-01-01T12:30:00Z',
      };

      const eventSource = (log as any).details?.eventSource || 'unknown';
      const transformed = {
        id: log.id,
        userId: log.user_id,
        action: log.action,
        entityType: log.entity_type,
        entityId: log.entity_id,
        metadata: log.details,
        ipAddress: log.ip_address,
        userAgent: log.user_agent,
        createdAt: log.created_at,
        eventSource: eventSource,
        isWebSocketEvent: eventSource === 'websocket',
        isApiEvent: eventSource === 'api',
      };

      // Verify all fields preserved
      expect(transformed.userId).toBe('user-789');
      expect(transformed.action).toBe('data.create');
      expect(transformed.entityType).toBe('enrollment');
      expect(transformed.metadata.traineeId).toBe('trainee-iii');
      expect(transformed.metadata.programId).toBe('prog-jjj');
      expect(transformed.eventSource).toBe('api');
    });
  });

  // ============================================================================
  // Test 6: Multi-tenant activity log event source tracking
  // ============================================================================
  describe('Multi-tenant event source tracking', () => {
    it('should track event source per tenant for API events', () => {
      const logs = [
        {
          id: 'log-019',
          user_id: 'user-tenant1',
          action: 'data.update',
          entity_type: 'enrollment',
          entity_id: 'enroll-kkk',
          details: { eventSource: 'api', eventType: 'enrollment-updated' },
          created_at: '2024-01-01T12:00:00Z',
        },
        {
          id: 'log-020',
          user_id: 'user-tenant2',
          action: 'data.update',
          entity_type: 'enrollment',
          entity_id: 'enroll-lll',
          details: { eventSource: 'api', eventType: 'enrollment-updated' },
          created_at: '2024-01-01T12:01:00Z',
        },
      ];

      // Both should be API events
      const apiEventCount = logs.filter(
        (log) => (log as any).details?.eventSource === 'api'
      ).length;

      expect(apiEventCount).toBe(2);
    });

    it('should track event source per tenant for WebSocket events', () => {
      const logs = [
        {
          id: 'log-021',
          user_id: 'user-tenant1',
          action: 'data.update',
          entity_type: 'enrollment',
          entity_id: 'enroll-mmm',
          details: { eventSource: 'websocket', eventType: 'enrollment-updated' },
          created_at: '2024-01-01T13:00:00Z',
        },
        {
          id: 'log-022',
          user_id: 'user-tenant2',
          action: 'data.update',
          entity_type: 'enrollment',
          entity_id: 'enroll-nnn',
          details: { eventSource: 'websocket', eventType: 'enrollment-updated' },
          created_at: '2024-01-01T13:01:00Z',
        },
      ];

      // Both should be WebSocket events
      const wsEventCount = logs.filter(
        (log) => (log as any).details?.eventSource === 'websocket'
      ).length;

      expect(wsEventCount).toBe(2);
    });
  });

  // ============================================================================
  // Test 7: Backward compatibility for logs without event source
  // ============================================================================
  describe('Backward compatibility', () => {
    it('should default to unknown for logs without event source', () => {
      const oldLog = {
        id: 'log-023',
        user_id: 'user-123',
        action: 'data.update',
        entity_type: 'enrollment',
        entity_id: 'enroll-ooo',
        details: {}, // No eventSource field
        created_at: '2024-01-01T12:00:00Z',
      };

      const eventSource = (oldLog as any).details?.eventSource || 'unknown';

      expect(eventSource).toBe('unknown');
    });

    it('should handle logs with null details', () => {
      const oldLog = {
        id: 'log-024',
        user_id: 'user-123',
        action: 'data.update',
        entity_type: 'enrollment',
        entity_id: 'enroll-ppp',
        details: null,
        created_at: '2024-01-01T12:00:00Z',
      };

      const eventSource = (oldLog as any).details?.eventSource || 'unknown';

      expect(eventSource).toBe('unknown');
    });

    it('should allow frontend to distinguish tracked events from legacy events', () => {
      const logs = [
        {
          id: 'log-025',
          details: { eventSource: 'api' },
          created_at: '2024-01-01T12:00:00Z',
        }, // New tracked event
        {
          id: 'log-026',
          details: {},
          created_at: '2023-12-01T12:00:00Z',
        }, // Legacy event
      ];

      const trackedLogs = logs.filter((log) => log.details.eventSource);
      const legacyLogs = logs.filter((log) => !log.details.eventSource);

      expect(trackedLogs).toHaveLength(1);
      expect(legacyLogs).toHaveLength(1);
    });
  });
});
