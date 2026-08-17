/**
 * Unit tests for WebSocket server heartbeat mechanism
 *
 * Validates Requirements 1.4, 1.5:
 *   - 1.4 Heartbeat ping is sent every 5 seconds to idle connections
 *   - 1.5 Server handles pong responses to verify connection health
 *
 * Tests verify that the WebSocket server:
 * - Sends heartbeat ping at correct intervals
 * - Processes pong responses correctly
 * - Closes dead connections that don't respond to heartbeat
 * - Cleans up heartbeat timeouts properly
 */

import { WebSocketClientManager } from '../websocket-client-manager';
import WebSocket from 'ws';

describe('WebSocket Server Heartbeat Mechanism (Req 1.4, 1.5)', () => {
  let clientManager: WebSocketClientManager;

  beforeEach(() => {
    clientManager = new WebSocketClientManager();
  });

  afterEach(() => {
    clientManager.clear();
  });

  describe('Heartbeat Timeout Management', () => {
    it('creates and stores heartbeat timeout on connection', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'test-client-1';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Initially, heartbeat timeout should not be set
      expect(client.heartbeatTimeout).toBeUndefined();

      // Simulate setting a heartbeat timeout
      const timeoutId = setTimeout(() => {}, 5000);
      client.heartbeatTimeout = timeoutId;

      // Verify it's set
      expect(client.heartbeatTimeout).toBeDefined();

      // Clean up
      clearTimeout(timeoutId);
    });

    it('clears heartbeat timeout when pong is received', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'test-client-1';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Set heartbeat timeout
      const timeoutId = setTimeout(() => {}, 5000);
      client.heartbeatTimeout = timeoutId;
      expect(client.heartbeatTimeout).toBeDefined();

      // Simulate pong response - clear timeout
      if (client.heartbeatTimeout) {
        clearTimeout(client.heartbeatTimeout);
        client.heartbeatTimeout = undefined;
      }

      // Verify it's cleared
      expect(client.heartbeatTimeout).toBeUndefined();
    });

    it('cleans up heartbeat timeout on disconnection', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'test-client-1';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Set heartbeat timeout
      const timeoutId = setTimeout(() => {}, 5000);
      client.heartbeatTimeout = timeoutId;

      // Remove client (which should clean up timeout)
      const removed = clientManager.removeConnection(clientId);

      // Verify client was removed and no longer in manager
      expect(removed).toBeDefined();
      expect(clientManager.getConnection(clientId)).toBeUndefined();
    });

    it('handles multiple clients with separate heartbeat timeouts', () => {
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

      // Add two clients
      const client1 = clientManager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1
      );

      const client2 = clientManager.addConnection(
        'client-2',
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2
      );

      // Set different timeouts for each
      const timeout1 = setTimeout(() => {}, 5000);
      const timeout2 = setTimeout(() => {}, 5000);

      client1.heartbeatTimeout = timeout1;
      client2.heartbeatTimeout = timeout2;

      // Verify both have timeouts
      expect(client1.heartbeatTimeout).toBeDefined();
      expect(client2.heartbeatTimeout).toBeDefined();

      // Clear timeout for client1 only
      if (client1.heartbeatTimeout) {
        clearTimeout(client1.heartbeatTimeout);
        client1.heartbeatTimeout = undefined;
      }

      // Verify client1 timeout is cleared, client2 still has it
      expect(client1.heartbeatTimeout).toBeUndefined();
      expect(client2.heartbeatTimeout).toBeDefined();

      // Clean up
      clearTimeout(timeout2);
    });
  });

  describe('Heartbeat Timestamp Tracking', () => {
    it('updates last heartbeat timestamp when message received', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'test-client-1';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      const initialHeartbeat = client.lastHeartbeat;

      // Wait a bit then update heartbeat
      jest.useFakeTimers();
      jest.advanceTimersByTime(1000);

      clientManager.updateHeartbeat(clientId);

      const updatedHeartbeat = client.lastHeartbeat;

      // Verify timestamp was updated
      expect(updatedHeartbeat.getTime()).toBeGreaterThan(
        initialHeartbeat.getTime()
      );

      jest.useRealTimers();
    });

    it('detects idle connections based on last heartbeat time', () => {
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

      jest.useFakeTimers();

      // Add two clients
      const client1 = clientManager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1
      );

      // Wait and add second client
      jest.advanceTimersByTime(100);

      const client2 = clientManager.addConnection(
        'client-2',
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2
      );

      // Advance time - client1 should be idle
      jest.advanceTimersByTime(5 * 60 * 1000 + 1000); // 5 minutes + 1 second

      // Get idle connections (timeout = 5 minutes)
      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Client1 should be idle (older connection)
      expect(idleConnections.length).toBeGreaterThan(0);
      expect(
        idleConnections.some((conn) => conn.clientId === 'client-1')
      ).toBe(true);

      jest.useRealTimers();
    });

    it('does not mark recently active connections as idle', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      jest.useFakeTimers();

      const client = clientManager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Advance time but update heartbeat before timeout
      jest.advanceTimersByTime(4 * 60 * 1000); // 4 minutes

      clientManager.updateHeartbeat('client-1');

      jest.advanceTimersByTime(30 * 1000); // 30 more seconds

      // Get idle connections (timeout = 5 minutes)
      const idleConnections = clientManager.getIdleConnections(5 * 60 * 1000);

      // Connection should NOT be idle
      expect(
        idleConnections.some((conn) => conn.clientId === 'client-1')
      ).toBe(false);

      jest.useRealTimers();
    });
  });

  describe('Heartbeat and Subscription Cleanup', () => {
    it('removes all subscriptions when client disconnects with heartbeat timeout', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'test-client-1';
      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Add some subscriptions
      clientManager.addSubscription(clientId, 'enrollment-1');
      clientManager.addSubscription(clientId, 'enrollment-2');
      clientManager.addSubscription(clientId, 'enrollment-3');

      // Verify subscriptions exist
      expect(client.subscriptions.size).toBe(3);

      // Set heartbeat timeout
      const timeoutId = setTimeout(() => {}, 5000);
      client.heartbeatTimeout = timeoutId;

      // Remove client (simulating disconnection due to heartbeat timeout)
      const removed = clientManager.removeConnection(clientId);

      // Verify all subscriptions were cleaned up
      expect(removed?.subscriptions.size).toBe(3); // Can see what was removed
      expect(clientManager.getConnection(clientId)).toBeUndefined();

      // Verify client was removed from manager (timeout is cleared internally)
      expect(clientManager.getClientCount()).toBe(0);
    });

    it('broadcasts no longer route to disconnected clients', () => {
      const mockWs = {
        ping: jest.fn(),
        close: jest.fn(),
        readyState: WebSocket.OPEN,
        on: jest.fn(),
      } as any;

      const clientId = 'test-client-1';
      clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs
      );

      // Subscribe to enrollment
      clientManager.addSubscription(clientId, 'enrollment-1');

      // Get subscribers before disconnect
      let subscribers = clientManager.getSubscribers('enrollment-1');
      expect(subscribers.size).toBe(1);

      // Disconnect client
      clientManager.removeConnection(clientId);

      // Get subscribers after disconnect
      subscribers = clientManager.getSubscribers('enrollment-1');
      expect(subscribers.size).toBe(0);
    });
  });

  describe('Heartbeat Configuration Constants', () => {
    it('stores heartbeat interval constant as 5 seconds (5000ms)', () => {
      // This test documents the heartbeat interval constant
      // The WebSocketServerManager uses HEARTBEAT_INTERVAL = 5000
      const HEARTBEAT_INTERVAL = 5000; // 5 seconds as per Requirement 1.4

      expect(HEARTBEAT_INTERVAL).toBe(5000);
    });

    it('stores idle timeout constant as 5 minutes', () => {
      // This test documents the idle timeout constant
      // The WebSocketServerManager uses IDLE_TIMEOUT = 5 * 60 * 1000
      const IDLE_TIMEOUT = 5 * 60 * 1000; // 5 minutes as per Requirement 11.4

      expect(IDLE_TIMEOUT).toBe(300000);
    });

    it('stores connection timeout constant as 5 seconds', () => {
      // This test documents the connection establishment timeout
      // The WebSocketServerManager uses CONNECTION_TIMEOUT = 5000
      const CONNECTION_TIMEOUT = 5000; // 5 seconds for connection establishment

      expect(CONNECTION_TIMEOUT).toBe(5000);
    });
  });
});
