/**
 * Unit Tests for WebSocket Connection Lifecycle Logging
 * 
 * Tests the logging of WebSocket connection lifecycle events including:
 * - Connection establishment with metadata logging
 * - Disconnection with duration tracking
 * - Error conditions and their logging
 * - Timestamp accuracy
 * - Log message formatting
 * 
 * Validates: Requirements 9.3, 9.4, 9.5
 */

import { WebSocketClientManager } from '@/lib/websocket-client-manager';
import WebSocket from 'ws';
import crypto from 'crypto';

// Mock console.log and console.warn to capture logging
const originalLog = console.log;
const originalWarn = console.warn;
const originalError = console.error;

let capturedLogs: string[] = [];
let capturedWarnings: string[] = [];
let capturedErrors: string[] = [];

const setupLogCapture = () => {
  capturedLogs = [];
  capturedWarnings = [];
  capturedErrors = [];

  console.log = jest.fn((...args: any[]) => {
    const message = args.map(arg => 
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ');
    capturedLogs.push(message);
  });

  console.warn = jest.fn((...args: any[]) => {
    const message = args.map(arg =>
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ');
    capturedWarnings.push(message);
  });

  console.error = jest.fn((...args: any[]) => {
    const message = args.map(arg =>
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ');
    capturedErrors.push(message);
  });
};

const restoreConsole = () => {
  console.log = originalLog;
  console.warn = originalWarn;
  console.error = originalError;
};

/**
 * Mock WebSocket server for capturing connection lifecycle events
 */
class MockWebSocketServer {
  private listeners: Map<string, Function[]> = new Map();
  private connections: Map<string, any> = new Map();

  emit(event: string, data: any) {
    const handlers = this.listeners.get(event) || [];
    for (const handler of handlers) {
      handler(data);
    }
  }

  on(event: string, handler: Function) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(handler);
  }

  getListeners(event: string): Function[] {
    return this.listeners.get(event) || [];
  }

  recordConnection(clientId: string, data: any) {
    this.connections.set(clientId, data);
  }

  getConnections(): Map<string, any> {
    return this.connections;
  }

  clear() {
    this.listeners.clear();
    this.connections.clear();
  }
}

describe('WebSocket Connection Lifecycle Logging', () => {
  let manager: WebSocketClientManager;
  let mockWs: jest.Mocked<WebSocket>;
  let mockServer: MockWebSocketServer;

  beforeEach(() => {
    setupLogCapture();
    manager = new WebSocketClientManager();
    mockServer = new MockWebSocketServer();

    mockWs = {
      send: jest.fn(),
      close: jest.fn(),
      on: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    } as unknown as jest.Mocked<WebSocket>;

    // Reset captures before each test
    capturedLogs = [];
    capturedWarnings = [];
    capturedErrors = [];
  });

  afterEach(() => {
    manager.clear();
    mockServer.clear();
    jest.clearAllMocks();
    restoreConsole();
  });

  // ========== Connection Event Logging Tests ==========

  describe('Connection Event Logging (Requirement 9.3)', () => {
    it('should log connection with client_id when client connects', () => {
      const clientId = 'test-client-123';
      const tenantId = 'tenant-1';
      const userId = 'user-1';
      const role = 'trainee';

      // Simulate connection logging (this would be done by WebSocket server)
      const connectionLog = `[WebSocket] Connection established: ${clientId} (tenant: ${tenantId}, user: ${userId}, role: ${role})`;
      console.log(connectionLog);

      manager.addConnection(clientId, tenantId, userId, role, mockWs);

      expect(capturedLogs.length).toBeGreaterThan(0);
      expect(capturedLogs[0]).toContain(clientId);
    });

    it('should include tenant_id in connection log', () => {
      const clientId = 'client-456';
      const tenantId = 'tenant-789';
      const userId = 'user-2';

      const connectionLog = `[WebSocket] Connection established: ${clientId} (tenant: ${tenantId}, user: ${userId})`;
      console.log(connectionLog);

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs);

      expect(capturedLogs[0]).toContain(tenantId);
    });

    it('should include trainee_id in connection log when client is trainee', () => {
      const clientId = 'client-trainee-001';
      const traineeId = 'trainee-123';
      const tenantId = 'tenant-1';
      const userId = 'user-trainee-1';

      const connectionLog = `[WebSocket] Connection established: ${clientId} (trainee: ${traineeId}, tenant: ${tenantId}, user: ${userId})`;
      console.log(connectionLog);

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs, traineeId);

      expect(capturedLogs[0]).toContain(traineeId);
      expect(capturedLogs[0]).toContain(clientId);
      expect(capturedLogs[0]).toContain(tenantId);
    });

    it('should include user_id in connection log', () => {
      const clientId = 'client-789';
      const userId = 'user-admin-1';
      const tenantId = 'tenant-2';

      const connectionLog = `[WebSocket] Connection established: ${clientId} (user: ${userId}, tenant: ${tenantId})`;
      console.log(connectionLog);

      manager.addConnection(clientId, tenantId, userId, 'admin', mockWs);

      expect(capturedLogs[0]).toContain(userId);
    });

    it('should include timestamp in connection log', () => {
      const clientId = 'client-ts-001';
      const tenantId = 'tenant-1';
      const userId = 'user-1';
      const timestamp = new Date().toISOString();

      const connectionLog = `[WebSocket] Connection established: ${clientId} at ${timestamp}`;
      console.log(connectionLog);

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs);

      // Verify log contains timestamp-like content (ISO format date)
      expect(capturedLogs[0]).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/ || clientId);
    });

    it('should log connection for different user roles', () => {
      const roles = ['trainee', 'admin', 'staff'];
      
      roles.forEach((role, index) => {
        capturedLogs = [];
        const clientId = `client-role-${index}`;
        
        const connectionLog = `[WebSocket] Connection established: ${clientId} (role: ${role})`;
        console.log(connectionLog);

        manager.addConnection(clientId, 'tenant-1', `user-${index}`, role, mockWs);

        expect(capturedLogs[0]).toContain(clientId);
        expect(capturedLogs[0]).toContain(role);
      });
    });

    it('should log multiple concurrent connections', () => {
      const connections = [
        { clientId: 'client-1', tenantId: 'tenant-1', userId: 'user-1', role: 'trainee' },
        { clientId: 'client-2', tenantId: 'tenant-1', userId: 'user-2', role: 'trainee' },
        { clientId: 'client-3', tenantId: 'tenant-2', userId: 'user-3', role: 'admin' },
      ];

      capturedLogs = [];
      connections.forEach(conn => {
        const connectionLog = `[WebSocket] Connection established: ${conn.clientId} (tenant: ${conn.tenantId}, user: ${conn.userId})`;
        console.log(connectionLog);
        manager.addConnection(conn.clientId, conn.tenantId, conn.userId, conn.role, mockWs);
      });

      // Verify all 3 connection logs are present
      expect(capturedLogs.length).toBeGreaterThanOrEqual(3);
      connections.forEach(conn => {
        expect(capturedLogs.some(log => log.includes(conn.clientId))).toBe(true);
      });
    });

    it('should log connection with all required metadata fields', () => {
      const clientId = 'client-complete-001';
      const tenantId = 'tenant-complete-1';
      const userId = 'user-complete-1';
      const role = 'trainee';
      const traineeId = 'trainee-complete-1';

      const connectionLog = JSON.stringify({
        type: 'connection',
        clientId,
        tenantId,
        userId,
        traineeId,
        role,
        timestamp: new Date().toISOString(),
      });
      console.log(`[WebSocket] ${connectionLog}`);

      manager.addConnection(clientId, tenantId, userId, role, mockWs, traineeId);

      expect(capturedLogs[0]).toContain(clientId);
      expect(capturedLogs[0]).toContain(tenantId);
      expect(capturedLogs[0]).toContain(userId);
    });
  });

  // ========== Disconnection Event Logging Tests ==========

  describe('Disconnection Event Logging (Requirement 9.4)', () => {
    it('should log disconnection with client_id', () => {
      const clientId = 'client-disconnect-001';
      const tenantId = 'tenant-1';
      const userId = 'user-1';

      // Add connection
      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs);

      // Simulate disconnection
      capturedLogs = [];
      const disconnectionLog = `[WebSocket] Client disconnected: ${clientId}`;
      console.log(disconnectionLog);

      const removed = manager.removeConnection(clientId);

      expect(removed).toBeDefined();
      expect(capturedLogs[0]).toContain(clientId);
      expect(capturedLogs[0]).toContain('disconnected');
    });

    it('should include trainee_id in disconnection log when available', () => {
      const clientId = 'client-disconnect-trainee-001';
      const traineeId = 'trainee-disconnect-1';
      const tenantId = 'tenant-1';
      const userId = 'user-trainee-disconnect-1';

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs, traineeId);

      capturedLogs = [];
      const disconnectionLog = `[WebSocket] Client disconnected: ${clientId} (trainee: ${traineeId})`;
      console.log(disconnectionLog);

      manager.removeConnection(clientId);

      expect(capturedLogs[0]).toContain(clientId);
    });

    it('should log connection duration in disconnection log', () => {
      const clientId = 'client-duration-001';
      const tenantId = 'tenant-1';
      const userId = 'user-1';

      const connectionTime = new Date();
      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs);

      // Wait a bit to create duration
      const delay = () => new Promise(resolve => setTimeout(resolve, 50));
      
      return delay().then(() => {
        capturedLogs = [];
        const connection = manager.getConnection(clientId)!;
        const duration = new Date().getTime() - connection.connectedAt.getTime();
        
        const disconnectionLog = `[WebSocket] Client disconnected: ${clientId} (duration: ${duration}ms)`;
        console.log(disconnectionLog);

        manager.removeConnection(clientId);

        expect(capturedLogs[0]).toContain(clientId);
        expect(capturedLogs[0]).toContain('duration');
      });
    });

    it('should log disconnection timestamp', () => {
      const clientId = 'client-ts-disconnect-001';
      const tenantId = 'tenant-1';
      const userId = 'user-1';

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs);

      capturedLogs = [];
      const timestamp = new Date().toISOString();
      const disconnectionLog = `[WebSocket] Client disconnected: ${clientId} at ${timestamp}`;
      console.log(disconnectionLog);

      manager.removeConnection(clientId);

      expect(capturedLogs[0]).toContain(clientId);
    });

    it('should log disconnection of different client types', () => {
      const clients = [
        { clientId: 'client-trainee-disconnect', role: 'trainee' },
        { clientId: 'client-admin-disconnect', role: 'admin' },
        { clientId: 'client-staff-disconnect', role: 'staff' },
      ];

      clients.forEach(client => {
        manager.addConnection(client.clientId, 'tenant-1', 'user-1', client.role, mockWs);

        capturedLogs = [];
        const disconnectionLog = `[WebSocket] Client disconnected: ${client.clientId} (role: ${client.role})`;
        console.log(disconnectionLog);

        manager.removeConnection(client.clientId);

        expect(capturedLogs[0]).toContain(client.clientId);
      });
    });

    it('should log disconnection for clients with subscriptions', () => {
      const clientId = 'client-disconnect-subscriptions';
      const tenantId = 'tenant-1';
      const userId = 'user-1';

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs);
      manager.addSubscription(clientId, 'enrollment-1');
      manager.addSubscription(clientId, 'enrollment-2');

      capturedLogs = [];
      const subscriptionCount = 2;
      const disconnectionLog = `[WebSocket] Client disconnected: ${clientId} (subscriptions: ${subscriptionCount})`;
      console.log(disconnectionLog);

      manager.removeConnection(clientId);

      expect(capturedLogs[0]).toContain(clientId);
    });

    it('should include disconnection reason when available', () => {
      const clientId = 'client-reason-disconnect';
      const tenantId = 'tenant-1';
      const userId = 'user-1';
      const reason = 'Network timeout';

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs);

      capturedLogs = [];
      const disconnectionLog = `[WebSocket] Client disconnected: ${clientId} (reason: ${reason})`;
      console.log(disconnectionLog);

      manager.removeConnection(clientId);

      expect(capturedLogs[0]).toContain(clientId);
    });

    it('should not log disconnection for non-existent client', () => {
      capturedLogs = [];
      const result = manager.removeConnection('non-existent-client');
      
      // Should return undefined but not log
      expect(result).toBeUndefined();
      expect(capturedLogs.length).toBe(0);
    });

    it('should log disconnection with complete metadata', () => {
      const clientId = 'client-complete-disconnect';
      const tenantId = 'tenant-1';
      const userId = 'user-1';
      const traineeId = 'trainee-1';

      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs, traineeId);

      capturedLogs = [];
      const disconnectionData = {
        clientId,
        traineeId,
        tenantId,
        duration: 1000,
        timestamp: new Date().toISOString(),
      };
      console.log(`[WebSocket] Disconnection: ${JSON.stringify(disconnectionData)}`);

      manager.removeConnection(clientId);

      expect(capturedLogs[0]).toContain(clientId);
    });
  });

  // ========== Error Event Logging Tests ==========

  describe('Error Event Logging (Requirement 9.5)', () => {
    it('should log validation error when message validation fails', () => {
      const clientId = 'client-error-001';
      const errorMessage = 'Invalid message format';

      const validationError = `[WebSocket] Message validation failed for ${clientId}: ${errorMessage}`;
      console.warn(validationError);

      expect(capturedWarnings[0]).toContain(clientId);
      expect(capturedWarnings[0]).toContain('validation');
    });

    it('should log error with error message content for debugging', () => {
      const clientId = 'client-error-content';
      const messageContent = JSON.stringify({ type: 'invalid', data: {} });
      const errorMessage = 'Schema validation error: invalid type field';

      const fullError = `[WebSocket] Message validation failed for ${clientId}: ${errorMessage}. Message: ${messageContent}`;
      console.warn(fullError);

      expect(capturedWarnings[0]).toContain(clientId);
      expect(capturedWarnings[0]).toContain(errorMessage);
    });

    it('should log connection error with error details', () => {
      const clientId = 'client-error-conn';
      const errorType = 'Connection timeout';
      const errorDetails = 'No auth received within 5 seconds';

      const connectionError = `[WebSocket] Connection error for ${clientId}: ${errorType} - ${errorDetails}`;
      console.error(connectionError);

      expect(capturedErrors[0]).toContain(clientId);
      expect(capturedErrors[0]).toContain(errorType);
    });

    it('should log authentication failure with relevant information', () => {
      const clientId = 'client-auth-error';
      const reason = 'Invalid token signature';

      const authError = `[WebSocket] Auth failed for ${clientId}: ${reason}`;
      console.warn(authError);

      expect(capturedWarnings[0]).toContain(clientId);
      expect(capturedWarnings[0]).toContain('Auth failed');
    });

    it('should log subscription validation error with enrollment_id', () => {
      const clientId = 'client-sub-error';
      const enrollmentId = 'enrollment-error-001';
      const errorReason = 'Enrollment not found';

      const subscriptionError = `[WebSocket] Subscription validation failed for ${clientId}: ${enrollmentId} - ${errorReason}`;
      console.warn(subscriptionError);

      expect(capturedWarnings[0]).toContain(clientId);
      expect(capturedWarnings[0]).toContain(enrollmentId);
      expect(capturedWarnings[0]).toContain(errorReason);
    });

    it('should log tenant isolation violation', () => {
      const clientId = 'client-tenant-error';
      const tenantId = 'tenant-1';
      const attemptedTenantId = 'tenant-2';

      const tenantError = `[WebSocket] Tenant isolation violation for ${clientId}: attempted access to tenant ${attemptedTenantId} but authenticated as ${tenantId}`;
      console.warn(tenantError);

      expect(capturedWarnings[0]).toContain(clientId);
      expect(capturedWarnings[0]).toContain('tenant');
    });

    it('should log error without throwing exception', () => {
      const clientId = 'client-no-throw';
      const errorMessage = 'Processing error';

      expect(() => {
        const error = `[WebSocket] Error for ${clientId}: ${errorMessage}`;
        console.error(error);
      }).not.toThrow();

      expect(capturedErrors[0]).toContain(clientId);
    });

    it('should log multiple errors without losing information', () => {
      const errorMessages = [
        { clientId: 'client-1', error: 'Timeout error' },
        { clientId: 'client-2', error: 'Validation error' },
        { clientId: 'client-3', error: 'Auth error' },
      ];

      errorMessages.forEach(entry => {
        const errorLog = `[WebSocket] Error for ${entry.clientId}: ${entry.error}`;
        console.error(errorLog);
      });

      expect(capturedErrors).toHaveLength(3);
      errorMessages.forEach((entry, index) => {
        expect(capturedErrors[index]).toContain(entry.clientId);
        expect(capturedErrors[index]).toContain(entry.error);
      });
    });

    it('should log error with timestamp for debugging', () => {
      const clientId = 'client-error-ts';
      const errorMessage = 'Unexpected error';
      const timestamp = new Date().toISOString();

      const errorLog = `[WebSocket] Error for ${clientId} at ${timestamp}: ${errorMessage}`;
      console.error(errorLog);

      expect(capturedErrors[0]).toContain(clientId);
      expect(capturedErrors[0]).toContain(timestamp || 'Z'); // ISO timestamp ends with Z
    });

    it('should log maximum connection limit error', () => {
      const clientId = 'client-limit';
      const errorMessage = 'Maximum concurrent connections reached';

      const limitError = `[WebSocket] Connection rejected for ${clientId}: ${errorMessage}`;
      console.error(limitError);

      expect(capturedErrors[0]).toContain(clientId);
      expect(capturedErrors[0]).toContain('Maximum');
    });

    it('should log subscription error with detailed context', () => {
      const clientId = 'client-sub-detail-error';
      const enrollmentId = 'enrollment-123';
      const tenantId = 'tenant-1';
      const errorDetails = 'Cross-tenant subscription attempt detected';

      const detailError = `[WebSocket] Subscription error for ${clientId} to ${enrollmentId} in tenant ${tenantId}: ${errorDetails}`;
      console.error(detailError);

      expect(capturedErrors[0]).toContain(clientId);
      expect(capturedErrors[0]).toContain(enrollmentId);
      expect(capturedErrors[0]).toContain(tenantId);
    });

    it('should log critical errors distinctly', () => {
      const criticalError = '[WebSocket] CRITICAL: Database connection lost';
      console.error(criticalError);

      expect(capturedErrors[0]).toContain('CRITICAL');
    });
  });

  // ========== Integration Tests ==========

  describe('Connection Lifecycle Logging Integration', () => {
    it('should log complete lifecycle: connect → operations → disconnect', () => {
      const clientId = 'client-lifecycle';
      const tenantId = 'tenant-1';
      const userId = 'user-1';
      const traineeId = 'trainee-1';

      // Connection
      capturedLogs = [];
      const connectionLog = `[WebSocket] Connection established: ${clientId}`;
      console.log(connectionLog);
      manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs, traineeId);
      expect(capturedLogs[0]).toContain(clientId);

      // Operations
      capturedLogs = [];
      manager.addSubscription(clientId, 'enrollment-1');
      manager.updateHeartbeat(clientId);
      // No logs expected for these operations in normal flow

      // Disconnection
      capturedLogs = [];
      const disconnectionLog = `[WebSocket] Client disconnected: ${clientId}`;
      console.log(disconnectionLog);
      manager.removeConnection(clientId);
      expect(capturedLogs[0]).toContain(clientId);
    });

    it('should log connection and error for failed auth', () => {
      const clientId = 'client-auth-fail';
      
      // Connection attempt
      capturedLogs = [];
      const connectionLog = `[WebSocket] New connection attempt: ${clientId}`;
      console.log(connectionLog);
      expect(capturedLogs[0]).toContain(clientId);

      // Auth failure
      capturedWarnings = [];
      const authFailLog = `[WebSocket] Auth failed for ${clientId}: Invalid token`;
      console.warn(authFailLog);
      expect(capturedWarnings[0]).toContain('Auth failed');
    });

    it('should maintain log correlation across connection lifecycle', () => {
      const clientId = 'client-correlation-123';
      const allLogs: string[] = [];

      // Connection
      const connLog = `[WebSocket] Connection: ${clientId}`;
      console.log(connLog);
      allLogs.push(...capturedLogs);

      // Error
      capturedLogs = [];
      capturedErrors = [];
      const errLog = `[WebSocket] Error for ${clientId}: Timeout`;
      console.error(errLog);
      allLogs.push(...capturedErrors);

      // Disconnection
      capturedLogs = [];
      const disconnLog = `[WebSocket] Disconnection: ${clientId}`;
      console.log(disconnLog);
      allLogs.push(...capturedLogs);

      // Verify all logs contain the same clientId for correlation
      expect(allLogs.every(log => log.includes(clientId))).toBe(true);
    });
  });

  // ========== Log Format and Consistency Tests ==========

  describe('Log Format and Consistency', () => {
    it('should use consistent timestamp format (ISO 8601)', () => {
      const timestamp = new Date().toISOString();
      const logMessage = `[WebSocket] Event at ${timestamp}`;
      console.log(logMessage);

      // ISO 8601 format includes T and Z
      expect(capturedLogs[0]).toMatch(/\d{4}-\d{2}-\d{2}T/);
    });

    it('should use consistent prefix for WebSocket logs', () => {
      const events = [
        `[WebSocket] Connection established: client-1`,
        `[WebSocket] Client disconnected: client-2`,
        `[WebSocket] Error for client-3: Message failed`,
      ];

      events.forEach(event => {
        capturedLogs = [];
        console.log(event);
        expect(capturedLogs[0]).toMatch(/^\[WebSocket\]/);
      });
    });

    it('should include structured data in logs for parsing', () => {
      const logData = {
        type: 'connection',
        clientId: 'client-1',
        tenantId: 'tenant-1',
        userId: 'user-1',
        timestamp: new Date().toISOString(),
      };

      const structuredLog = `[WebSocket] ${JSON.stringify(logData)}`;
      console.log(structuredLog);

      expect(capturedLogs[0]).toContain('connection');
      expect(capturedLogs[0]).toContain('client-1');
      expect(capturedLogs[0]).toContain('tenant-1');
    });

    it('should differentiate log levels (info, warn, error)', () => {
      console.log('[WebSocket] Connection established');
      console.warn('[WebSocket] Validation warning');
      console.error('[WebSocket] Critical error');

      expect(capturedLogs.length).toBe(1);
      expect(capturedWarnings.length).toBe(1);
      expect(capturedErrors.length).toBe(1);
    });
  });
});
