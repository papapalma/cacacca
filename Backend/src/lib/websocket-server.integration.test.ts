/**
 * Integration Tests: WebSocket Server with Event Bus (Task 3.7)
 *
 * Validates: Requirements 3.2, 3.3, 3.4
 *
 * Verifies that:
 * 1. Event bus is integrated with broadcast service
 * 2. Events are properly routed to subscribed clients
 * 3. Tenant isolation is maintained
 */

jest.mock('@/lib/websocket-client-manager');
jest.mock('@/utils/logger');

import WebSocket from 'ws';
import crypto from 'crypto';

describe('Task 3.7: Integrate Event Bus with WebSocket Server', () => {
  // Import these AFTER mocks are set up
  let enrollmentEventBus: any;
  let webSocketBroadcastService: any;
  let webSocketClientManager: any;

  beforeAll(() => {
    enrollmentEventBus = require('./enrollment-event-bus').enrollmentEventBus;
    webSocketBroadcastService = require('@/services/websocket-broadcast-service')
      .webSocketBroadcastService;
    webSocketClientManager = require('./websocket-client-manager').webSocketClientManager;
  });

  describe('Broadcast Service Event Bus Integration', () => {
    it('should be subscribed to enrollment-updated events', () => {
      const listenerCount = enrollmentEventBus.listenerCount('enrollment-updated');
      expect(listenerCount).toBeGreaterThan(0);
    });

    it('should be subscribed to enrollment-added events', () => {
      const listenerCount = enrollmentEventBus.listenerCount('enrollment-added');
      expect(listenerCount).toBeGreaterThan(0);
    });

    it('should be subscribed to enrollment-removed events', () => {
      const listenerCount = enrollmentEventBus.listenerCount('enrollment-removed');
      expect(listenerCount).toBeGreaterThan(0);
    });
  });

  describe('Event to WebSocket Flow', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should broadcast enrollment-updated event to subscribed clients', async () => {
      const mockWs = {
        send: jest.fn(),
        readyState: WebSocket.OPEN,
      };

      const mockClient = {
        clientId: crypto.randomUUID(),
        tenantId: 'tenant-123',
        ws: mockWs,
      };

      (webSocketClientManager.getSubscribersByTenant as jest.Mock).mockReturnValue([
        mockClient,
      ]);
      (webSocketClientManager.getConnection as jest.Mock).mockReturnValue(mockClient);

      const enrollment = {
        id: 'enrollment-id-1',
        trainee_id: 'trainee-789',
        program_id: 'program-123',
        status: 'active',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      const event = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
        userId: 'admin-123',
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(mockWs.send).toHaveBeenCalled();
      const sentData = mockWs.send.mock.calls[0][0];
      const message = JSON.parse(sentData);
      expect(message.type).toBe('enrollment-updated');
      expect(message.data.enrollment).toEqual(enrollment);
    });

    it('should only broadcast to clients in the same tenant', async () => {
      const mockWs1 = { send: jest.fn(), readyState: WebSocket.OPEN };
      const mockWs2 = { send: jest.fn(), readyState: WebSocket.OPEN };

      const tenant1Client = {
        clientId: crypto.randomUUID(),
        tenantId: 'tenant-123',
        ws: mockWs1,
      };

      const tenant2Client = {
        clientId: crypto.randomUUID(),
        tenantId: 'tenant-456',
        ws: mockWs2,
      };

      (webSocketClientManager.getSubscribersByTenant as jest.Mock).mockReturnValue([
        tenant1Client,
      ]);
      (webSocketClientManager.getConnection as jest.Mock).mockReturnValue(tenant1Client);

      const enrollment = {
        id: 'enrollment-id-1',
        trainee_id: 'trainee-789',
        program_id: 'program-123',
        status: 'active',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      const event = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      };

      enrollmentEventBus.emit(event);
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(mockWs1.send).toHaveBeenCalled();
      expect(mockWs2.send).not.toHaveBeenCalled();
    });

    it('should handle all enrollment event types', async () => {
      const mockWs = { send: jest.fn(), readyState: WebSocket.OPEN };
      const mockClient = {
        clientId: crypto.randomUUID(),
        tenantId: 'tenant-123',
        ws: mockWs,
      };

      (webSocketClientManager.getSubscribersByTenant as jest.Mock).mockReturnValue([
        mockClient,
      ]);
      (webSocketClientManager.getConnection as jest.Mock).mockReturnValue(mockClient);

      const enrollment = {
        id: 'enrollment-id-1',
        trainee_id: 'trainee-789',
        program_id: 'program-123',
        status: 'active',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      // Test enrollment-added
      enrollmentEventBus.emit({
        type: 'enrollment-added',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      });

      await new Promise((resolve) => setTimeout(resolve, 50));

      // Test enrollment-updated
      enrollmentEventBus.emit({
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      });

      await new Promise((resolve) => setTimeout(resolve, 50));

      // Test enrollment-removed
      enrollmentEventBus.emit({
        type: 'enrollment-removed',
        enrollmentId: 'enrollment-id-1',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      });

      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(mockWs.send).toHaveBeenCalledTimes(3);

      const calls = mockWs.send.mock.calls;
      expect(JSON.parse(calls[0][0]).type).toBe('enrollment-added');
      expect(JSON.parse(calls[1][0]).type).toBe('enrollment-updated');
      expect(JSON.parse(calls[2][0]).type).toBe('enrollment-removed');
    });
  });
});
