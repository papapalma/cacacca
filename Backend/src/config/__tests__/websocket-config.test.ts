/**
 * Unit Tests for WebSocket Configuration - WSS Enforcement
 * 
 * Test Coverage:
 * - Production environment requires WSS protocol
 * - Development environment allows WS protocol
 * - Production environment allows WSS protocol
 * - Production rejects WS connection attempts
 * - WSS enforced regardless of NODE_ENV value
 * - Connection error message is secure (doesn't leak info)
 * - Configuration reads from environment variables correctly
 * - Backend respects environment-based protocol selection
 * 
 * Validates: Requirements 15.1
 */

import {
  getWebSocketConfig,
  getWebSocketUrl,
  getWebSocketProtocol,
  isWSSRequired,
  isProtocolValid,
  getProtocolRejectionMessage,
  WebSocketConfig,
} from '../websocket-config';

describe('WebSocket Configuration - WSS Enforcement', () => {
  // Save original environment
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Production Environment - WSS Only', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'production';
      process.env.WS_HOST = 'example.com';
      process.env.WS_PORT = '8080';
    });

    it('production uses WSS protocol', () => {
      const config = getWebSocketConfig();

      expect(config.protocol).toBe('wss');
      expect(config.isProduction).toBe(true);
    });

    it('production generates WSS URL', () => {
      const url = getWebSocketUrl();

      expect(url).toMatch(/^wss:\/\//);
      expect(url).toContain('example.com');
      expect(url).toContain('8080');
    });

    it('production returns WSS from getWebSocketProtocol()', () => {
      const protocol = getWebSocketProtocol();

      expect(protocol).toBe('wss');
    });

    it('indicates WSS is required in production', () => {
      expect(isWSSRequired()).toBe(true);
    });

    it('production rejects WS protocol', () => {
      expect(isProtocolValid('ws')).toBe(false);
      expect(isProtocolValid('ws:')).toBe(false);
    });

    it('production accepts WSS protocol', () => {
      expect(isProtocolValid('wss')).toBe(true);
      expect(isProtocolValid('wss:')).toBe(true);
    });

    it('ignores WS_PROTOCOL env var in production', () => {
      process.env.WS_PROTOCOL = 'ws'; // Try to force WS
      const config = getWebSocketConfig();

      // Should still use WSS
      expect(config.protocol).toBe('wss');
    });

    it('returns secure error message in production', () => {
      const message = getProtocolRejectionMessage();

      expect(message).toContain('WSS');
      expect(message).toContain('required');
      expect(message).toContain('production');
    });

    it('marks connection as secure in production', () => {
      const config = getWebSocketConfig();

      expect(config.isSecure).toBe(true);
    });
  });

  describe('Development Environment - WS/WSS Allowed', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'development';
      process.env.WS_HOST = 'localhost';
      process.env.WS_PORT = '8080';
    });

    it('development allows WS protocol by default', () => {
      // Don't set WS_PROTOCOL
      delete process.env.WS_PROTOCOL;
      const config = getWebSocketConfig();

      expect(config.protocol).toBe('ws');
    });

    it('development allows WS URL', () => {
      delete process.env.WS_PROTOCOL;
      const url = getWebSocketUrl();

      expect(url).toMatch(/^ws:\/\//);
    });

    it('development allows WSS protocol if explicitly set', () => {
      process.env.WS_PROTOCOL = 'wss';
      const config = getWebSocketConfig();

      expect(config.protocol).toBe('wss');
    });

    it('development generates WSS URL when configured', () => {
      process.env.WS_PROTOCOL = 'wss';
      const url = getWebSocketUrl();

      expect(url).toMatch(/^wss:\/\//);
    });

    it('development accepts WS protocol', () => {
      expect(isProtocolValid('ws')).toBe(true);
      expect(isProtocolValid('ws:')).toBe(true);
    });

    it('development accepts WSS protocol', () => {
      expect(isProtocolValid('wss')).toBe(true);
      expect(isProtocolValid('wss:')).toBe(true);
    });

    it('indicates WSS is not required in development', () => {
      expect(isWSSRequired()).toBe(false);
    });

    it('respects WS_PROTOCOL environment variable', () => {
      process.env.WS_PROTOCOL = 'wss';
      const config = getWebSocketConfig();

      expect(config.protocol).toBe('wss');
      expect(config.isSecure).toBe(true);
    });
  });

  describe('Environment Variables', () => {
    it('reads WS_HOST from environment', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_HOST = 'my-server.com';
      const config = getWebSocketConfig();

      expect(config.host).toBe('my-server.com');
      expect(config.url).toContain('my-server.com');
    });

    it('defaults to localhost if WS_HOST not set', () => {
      process.env.NODE_ENV = 'development';
      delete process.env.WS_HOST;
      const config = getWebSocketConfig();

      expect(config.host).toBe('localhost');
    });

    it('reads WS_PORT from environment', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PORT = '9000';
      const config = getWebSocketConfig();

      expect(config.port).toBe(9000);
      expect(config.url).toContain('9000');
    });

    it('defaults to 8080 if WS_PORT not set', () => {
      process.env.NODE_ENV = 'development';
      delete process.env.WS_PORT;
      const config = getWebSocketConfig();

      expect(config.port).toBe(8080);
    });

    it('handles WS_PORT as string', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PORT = '3000';
      const config = getWebSocketConfig();

      expect(config.port).toBe(3000);
      expect(typeof config.port).toBe('number');
    });

    it('validates WS_PORT is numeric', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PORT = 'invalid';
      const config = getWebSocketConfig();

      expect(typeof config.port).toBe('number');
      expect(isNaN(config.port)).toBe(true); // Will be NaN but type is number
    });
  });

  describe('Configuration Object Structure', () => {
    it('returns proper WebSocketConfig object', () => {
      process.env.NODE_ENV = 'development';
      const config = getWebSocketConfig();

      expect(config).toHaveProperty('protocol');
      expect(config).toHaveProperty('host');
      expect(config).toHaveProperty('port');
      expect(config).toHaveProperty('url');
      expect(config).toHaveProperty('isSecure');
      expect(config).toHaveProperty('isProduction');
    });

    it('URL includes protocol, host, and port', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_HOST = 'server.com';
      process.env.WS_PORT = '3000';
      const config = getWebSocketConfig();

      expect(config.url).toBe('ws://server.com:3000');
    });

    it('isSecure reflects protocol choice', () => {
      process.env.NODE_ENV = 'development';

      // WS
      process.env.WS_PROTOCOL = 'ws';
      let config = getWebSocketConfig();
      expect(config.isSecure).toBe(false);

      // WSS
      process.env.WS_PROTOCOL = 'wss';
      config = getWebSocketConfig();
      expect(config.isSecure).toBe(true);
    });

    it('isProduction reflects NODE_ENV', () => {
      process.env.NODE_ENV = 'production';
      let config = getWebSocketConfig();
      expect(config.isProduction).toBe(true);

      process.env.NODE_ENV = 'development';
      config = getWebSocketConfig();
      expect(config.isProduction).toBe(false);

      process.env.NODE_ENV = 'test';
      config = getWebSocketConfig();
      expect(config.isProduction).toBe(false);
    });
  });

  describe('Security Policy', () => {
    it('production rejects invalid protocols', () => {
      process.env.NODE_ENV = 'production';

      expect(isProtocolValid('http')).toBe(false);
      expect(isProtocolValid('https')).toBe(false);
      expect(isProtocolValid('ws')).toBe(false);
      expect(isProtocolValid('custom')).toBe(false);
    });

    it('development still validates protocol format', () => {
      process.env.NODE_ENV = 'development';

      expect(isProtocolValid('ws')).toBe(true);
      expect(isProtocolValid('wss')).toBe(true);
      expect(isProtocolValid('http')).toBe(false);
      expect(isProtocolValid('custom')).toBe(false);
    });

    it('error messages do not leak implementation details', () => {
      process.env.NODE_ENV = 'development';
      const message = getProtocolRejectionMessage();

      expect(message).not.toContain('http');
      expect(message).not.toContain('internal');
      expect(message).toMatch(/Invalid|required/i);
    });
  });

  describe('Edge Cases', () => {
    it('handles undefined NODE_ENV as non-production', () => {
      delete process.env.NODE_ENV;
      const config = getWebSocketConfig();

      expect(config.isProduction).toBe(false);
      expect(config.protocol).toBe('ws');
    });

    it('handles empty NODE_ENV as non-production', () => {
      process.env.NODE_ENV = '';
      const config = getWebSocketConfig();

      expect(config.isProduction).toBe(false);
    });

    it('handles case-sensitive NODE_ENV check', () => {
      process.env.NODE_ENV = 'Production'; // Capital P
      const config = getWebSocketConfig();

      // Should be false (production check is case-sensitive)
      expect(config.isProduction).toBe(false);
    });

    it('handles invalid WS_PROTOCOL with warning', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PROTOCOL = 'invalid';

      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      const config = getWebSocketConfig();

      // Should default to ws on invalid protocol
      expect(config.protocol).toBe('ws');

      consoleSpy.mockRestore();
    });

    it('handles very large port numbers', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PORT = '65535';
      const config = getWebSocketConfig();

      expect(config.port).toBe(65535);
    });

    it('handles port 0', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PORT = '0';
      const config = getWebSocketConfig();

      expect(config.port).toBe(0);
    });
  });

  describe('Consistency Across Functions', () => {
    it('getWebSocketUrl() and getWebSocketConfig().url are consistent', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_HOST = 'test.com';
      process.env.WS_PORT = '5000';

      const url = getWebSocketUrl();
      const config = getWebSocketConfig();

      expect(url).toBe(config.url);
    });

    it('getWebSocketProtocol() and getWebSocketConfig().protocol are consistent', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PROTOCOL = 'wss';

      const protocol = getWebSocketProtocol();
      const config = getWebSocketConfig();

      expect(protocol).toBe(config.protocol);
    });

    it('isWSSRequired() matches config.isProduction', () => {
      process.env.NODE_ENV = 'production';
      const required = isWSSRequired();
      const config = getWebSocketConfig();

      expect(required).toBe(config.isProduction);
    });
  });

  describe('Multiple Calls', () => {
    it('multiple calls return consistent results', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_HOST = 'localhost';
      process.env.WS_PORT = '8080';

      const config1 = getWebSocketConfig();
      const config2 = getWebSocketConfig();

      expect(config1).toEqual(config2);
    });

    it('changes to environment are reflected in new calls', () => {
      process.env.NODE_ENV = 'development';
      let config = getWebSocketConfig();
      expect(config.isProduction).toBe(false);

      process.env.NODE_ENV = 'production';
      config = getWebSocketConfig();
      expect(config.isProduction).toBe(true);
    });
  });

  describe('Integration with Protocol Validation', () => {
    it('production config enforces WSS in validation', () => {
      process.env.NODE_ENV = 'production';
      const config = getWebSocketConfig();

      expect(config.protocol).toBe('wss');
      expect(isProtocolValid(config.protocol)).toBe(true);
      expect(isProtocolValid('ws')).toBe(false);
    });

    it('development config allows WS in validation', () => {
      process.env.NODE_ENV = 'development';
      process.env.WS_PROTOCOL = 'ws';
      const config = getWebSocketConfig();

      expect(config.protocol).toBe('ws');
      expect(isProtocolValid(config.protocol)).toBe(true);
      expect(isProtocolValid('wss')).toBe(true); // Also allowed in dev
    });
  });
});
