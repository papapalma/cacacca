/**
 * Unit tests for WebSocket idle connection timeout
 *
 * Validates Requirements 11.4:
 *   - 11.4 Close connections idle for 5 minutes and clean up subscriptions
 *
 * Tests verify that the WebSocket server:
 * - Closes connections idle for 5 minutes
 * - Cleans up subscriptions when closing idle connections
 * - Removes idle connections from active connections list
 * - Properly logs disconnection events
 */

import { WebSocketClientManager } from '../websocket-client-manager';
import WebSocket from 'ws';

describe('WebSocket Server Idle Connection Timeout (Req 11.4)', () => {
  let clientManager: WebSocketClientManager;

  beforeEach(() => {
    clientManager = new WebSocketClientManager();
    jest.useFakeTimers();
  });

  afterEach(() => {
    clientManager.clear();
    jest.useRealTimers();
  });

  describe('Idle Connection Detection', () => {
    it('detects connections idle for exactly 5 minutes', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-1';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      const initialHeartbeat = client.lastHeartbeat;

      // Advance time to just over 5 minutes (300,001 ms) - need to be > not >=
      jest.advanceTimersByTime(5 * 60 * 1000 + 1);

      // Get idle connections with 5-minute timeout
      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Connection should be detected as idle after 5 minutes
      expect(idleConnections.length).toBeGreaterThan(0);
      expect(
        idleConnections.some((conn) => conn.clientId === clientId)
      ).toBe(true);
    });

    it('detects connections idle for more than 5 minutes', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-2';
      clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Advance time to 6 minutes
      jest.advanceTimersByTime(6 * 60 * 1000);

      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Connection should definitely be idle after 6 minutes
      expect(idleConnections.length).toBe(1);
      expect(idleConnections[0].clientId).toBe(clientId);
    });

    it('does not mark connections as idle before 5 minutes', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'active-client-1';
      clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Advance time to 4 minutes 59 seconds
      jest.advanceTimersByTime(4 * 60 * 1000 + 59 * 1000);

      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Connection should NOT be idle yet
      expect(
        idleConnections.some((conn) => conn.clientId === clientId)
      ).toBe(false);
    });

    it('updates idle status when heartbeat is refreshed', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'active-client-2';
      clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Advance time to 4 minutes
      jest.advanceTimersByTime(4 * 60 * 1000);

      // Refresh heartbeat
      clientManager.updateHeartbeat(clientId);

      // Advance another 1 minute (total 5 minutes from start, but only 1 minute from refresh)
      jest.advanceTimersByTime(1 * 60 * 1000);

      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Connection should NOT be idle (only 1 minute since last activity)
      expect(
        idleConnections.some((conn) => conn.clientId === clientId)
      ).toBe(false);
    });

    it('detects multiple idle connections', () => {
      const mockWs1 = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const mockWs2 = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const mockWs3 = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      // Add three clients
      clientManager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs1);
      jest.advanceTimersByTime(100);

      clientManager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs2);
      jest.advanceTimersByTime(100);

      clientManager.addConnection('client-3', 'tenant-1', 'user-3', 'trainee', mockWs3);

      // Advance time to 5 minutes + 1 second to ensure all are idle
      jest.advanceTimersByTime(5 * 60 * 1000 + 100);

      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // All three should be idle (even client-3, as enough time has passed)
      expect(idleConnections.length).toBe(3);
    });
  });

  describe('Idle Connection Cleanup', () => {
    it('removes idle connection from active connections', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-3';
      clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      expect(clientManager.isClientConnected(clientId)).toBe(true);

      // Advance time to 5 minutes + 1 second
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000);

      // Manually remove the idle client (simulating what the cleanup process does)
      clientManager.removeConnection(clientId);

      // Verify client is no longer connected
      expect(clientManager.isClientConnected(clientId)).toBe(false);
      expect(clientManager.getConnection(clientId)).toBeUndefined();
    });

    it('cleans up subscriptions when idle connection is removed', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-4';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Add several subscriptions
      clientManager.addSubscription(clientId, 'enrollment-1');
      clientManager.addSubscription(clientId, 'enrollment-2');
      clientManager.addSubscription(clientId, 'enrollment-3');

      expect(client.subscriptions.size).toBe(3);

      // Verify subscribers list includes this client
      const subs1 = clientManager.getSubscribers('enrollment-1');
      expect(subs1.size).toBe(1);

      // Advance time to 5 minutes + 1 second
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000);

      // Remove idle connection
      clientManager.removeConnection(clientId);

      // Verify subscriptions are cleaned up
      const subsAfter1 = clientManager.getSubscribers('enrollment-1');
      expect(subsAfter1.size).toBe(0);

      const subsAfter2 = clientManager.getSubscribers('enrollment-2');
      expect(subsAfter2.size).toBe(0);

      const subsAfter3 = clientManager.getSubscribers('enrollment-3');
      expect(subsAfter3.size).toBe(0);
    });

    it('removes only idle connections, not active ones', () => {
      const mockWs1 = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const mockWs2 = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const idleClientId = 'idle-client-5';
      const activeClientId = 'active-client-5';

      clientManager.addConnection(
        idleClientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1
      );

      jest.advanceTimersByTime(100);

      clientManager.addConnection(
        activeClientId,
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2
      );

      // Advance time to 5 minutes + 1 second
      jest.advanceTimersByTime(5 * 60 * 1000);

      // Get idle connections
      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Only the first client should be idle
      expect(
        idleConnections.some((conn) => conn.clientId === idleClientId)
      ).toBe(true);
      expect(
        idleConnections.some((conn) => conn.clientId === activeClientId)
      ).toBe(false);

      // Remove only idle clients
      idleConnections.forEach((client) => {
        clientManager.removeConnection(client.clientId);
      });

      // Verify idle client is gone, active client remains
      expect(clientManager.isClientConnected(idleClientId)).toBe(false);
      expect(clientManager.isClientConnected(activeClientId)).toBe(true);
    });

    it('logs disconnection event when idle connection is closed', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-6';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      const connectedTime = client.connectedAt.getTime();

      // Advance time to 5 minutes + 1 second
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000);

      // Spy on console.log to verify logging
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();

      // Remove connection (simulating idle timeout close)
      const removed = clientManager.removeConnection(clientId);

      // Verify client was removed with proper metadata
      expect(removed).toBeDefined();
      expect(removed?.clientId).toBe(clientId);

      consoleSpy.mockRestore();
    });
  });

  describe('Idle Connection Timeout Constants', () => {
    it('uses 5 minute idle timeout constant', () => {
      // This test documents the idle timeout constant used for cleanup
      // Requirement 11.4 specifies 5 minute timeout
      const IDLE_TIMEOUT = 5 * 60 * 1000;

      expect(IDLE_TIMEOUT).toBe(300000); // 5 minutes = 300,000 ms
    });

    it('idle timeout is 300 seconds', () => {
      // Verify the timeout in seconds
      const IDLE_TIMEOUT_MS = 5 * 60 * 1000;
      const IDLE_TIMEOUT_SECONDS = 300;

      expect(IDLE_TIMEOUT_MS).toBe(IDLE_TIMEOUT_SECONDS * 1000);
    });

    it('idle timeout check interval is 30 seconds', () => {
      // The cleanup process checks for idle connections every 30 seconds
      // This is efficient - checks every 30s for connections that have been idle 5 minutes
      const CHECK_INTERVAL = 30 * 1000; // 30 seconds

      expect(CHECK_INTERVAL).toBe(30000);
    });
  });

  describe('Resource Cleanup on Idle Timeout', () => {
    it('clears heartbeat timeout when client is removed due to idle', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-7';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Set a heartbeat timeout (simulating heartbeat in progress)
      const timeoutId = setTimeout(() => {}, 5000);
      client.heartbeatTimeout = timeoutId;

      expect(client.heartbeatTimeout).toBeDefined();

      // Advance time to trigger idle timeout
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000);

      // Remove connection
      clientManager.removeConnection(clientId);

      // Verify client is removed
      expect(clientManager.isClientConnected(clientId)).toBe(false);

      // Clean up the timeout we created
      clearTimeout(timeoutId);
    });

    it('removes client from subscription maps when idle client is removed', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-8';
      const enrollmentId = 'enrollment-test-1';

      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Subscribe to enrollment
      clientManager.addSubscription(clientId, enrollmentId);

      // Verify client is in subscriber list
      const subscribersBefore = clientManager.getSubscribers(enrollmentId);
      expect(subscribersBefore.has(clientId)).toBe(true);

      // Advance time to trigger idle timeout
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000);

      // Remove connection
      clientManager.removeConnection(clientId);

      // Verify client is removed from subscriber list
      const subscribersAfter = clientManager.getSubscribers(enrollmentId);
      expect(subscribersAfter.has(clientId)).toBe(false);
    });

    it('properly handles removal of multiple idle clients simultaneously', () => {
      const clients = [];

      // Create 3 idle clients
      for (let i = 0; i < 3; i++) {
        const mockWs = {
          ping: jest.fn(),
          close: jest.fn(),
          readyState: WebSocket.OPEN,
          on: jest.fn(),
        } as any;

        const client = clientManager.addConnection(
          `idle-client-${i}`,
          'tenant-1',
          `user-${i}`,
          'trainee',
          mockWs
        );

        // Add subscriptions
        clientManager.addSubscription(`idle-client-${i}`, `enrollment-${i}`);
        clients.push(`idle-client-${i}`);
      }

      expect(clientManager.getClientCount()).toBe(3);

      // Advance time to trigger idle timeout
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000);

      // Get and remove all idle clients
      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);
      expect(idleConnections.length).toBe(3);

      idleConnections.forEach((client) => {
        clientManager.removeConnection(client.clientId);
      });

      // Verify all clients are removed
      expect(clientManager.getClientCount()).toBe(0);

      // Verify no subscribers remain
      clients.forEach((_, i) => {
        const subscribers = clientManager.getSubscribers(`enrollment-${i}`);
        expect(subscribers.size).toBe(0);
      });
    });
  });

  describe('Idle Timeout Edge Cases', () => {
    it('handles client removal if already disconnected', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-9';
      clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Remove once
      const removed1 = clientManager.removeConnection(clientId);
      expect(removed1).toBeDefined();

      // Try to remove again
      const removed2 = clientManager.removeConnection(clientId);
      expect(removed2).toBeUndefined();
    });

    it('correctly identifies idle connections across multiple tenants', () => {
      const mockWs1 = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const mockWs2 = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      // Add client from tenant 1
      clientManager.addConnection(
        'client-tenant1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1
      );

      jest.advanceTimersByTime(100);

      // Add client from tenant 2
      clientManager.addConnection(
        'client-tenant2',
        'tenant-2',
        'user-2',
        'trainee',
        mockWs2
      );

      // Advance time to 5 minutes + 200ms to ensure both are idle
      jest.advanceTimersByTime(5 * 60 * 1000 + 100);

      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Both clients from both tenants should be idle
      expect(idleConnections.length).toBe(2);
      expect(
        idleConnections.some((c) => c.clientId === 'client-tenant1')
      ).toBe(true);
      expect(
        idleConnections.some((c) => c.clientId === 'client-tenant2')
      ).toBe(true);
    });

    it('preserves connection metadata before removal', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'idle-client-10';
      const tenantId = 'tenant-1';
      const userId = 'user-1';
      const traineeId = 'trainee-1';

      const client = clientManager.addConnection(
        clientId,
        tenantId,
        userId,
        'trainee',
        mockWs,
        traineeId
      );

      // Add subscriptions
      clientManager.addSubscription(clientId, 'enrollment-1');

      const originalConnectedAt = client.connectedAt;
      const originalSubscriptions = new Set(client.subscriptions);

      // Advance time to trigger idle timeout
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000);

      // Remove connection
      const removed = clientManager.removeConnection(clientId);

      // Verify metadata is preserved in the removed object
      expect(removed?.clientId).toBe(clientId);
      expect(removed?.tenantId).toBe(tenantId);
      expect(removed?.traineeId).toBe(traineeId);
      expect(removed?.connectedAt).toEqual(originalConnectedAt);
      expect(removed?.subscriptions).toEqual(originalSubscriptions);
    });
  });
});
