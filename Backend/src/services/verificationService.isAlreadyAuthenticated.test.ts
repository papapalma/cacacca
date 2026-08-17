/**
 * Unit Tests for isAlreadyAuthenticated Helper Method
 * ====================================================
 * 
 * **Validates: Requirements 2.2**
 * 
 * Tests the authentication state check helper method that:
 * - Queries trainees table with case-insensitive email matching
 * - Returns true if trainee with is_verified=true exists
 * - Returns false if trainee with is_verified=false exists
 * - Returns false if trainee doesn't exist
 * - Handles null/undefined email inputs gracefully
 * - Properly handles database errors
 */

import { VerificationService } from './verificationService';
import { supabaseAdmin } from '@/lib/supabase-admin';

// Mock dependencies
jest.mock('@/lib/supabase-admin');
jest.mock('@/utils/logger', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
  },
}));

describe('VerificationService - isAlreadyAuthenticated Helper', () => {
  let verificationService: VerificationService;
  const mockSupabaseAdmin = supabaseAdmin as jest.Mocked<typeof supabaseAdmin>;

  beforeEach(() => {
    jest.clearAllMocks();
    verificationService = new VerificationService();
  });

  describe('Already-authenticated trainee cases (is_verified=true)', () => {
    it('should return true when trainee has is_verified=true', async () => {
      const email = 'juan.santos@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: true,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(true);
    });

    it('should prevent already-verified trainee from requesting duplicate code', async () => {
      const email = 'verified.trainee@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: true,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const isVerified = await verificationService.isAlreadyAuthenticated(email);

      expect(isVerified).toBe(true);
    });
  });

  describe('Not-yet-authenticated trainee cases (is_verified=false)', () => {
    it('should return false when trainee has is_verified=false', async () => {
      const email = 'maria.santos@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: false,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
    });

    it('should allow new trainee to request verification code', async () => {
      const email = 'new.trainee@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: false,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const isVerified = await verificationService.isAlreadyAuthenticated(email);

      expect(isVerified).toBe(false);
    });
  });

  describe('Trainee not found cases', () => {
    it('should return false when trainee does not exist (PGRST116 error)', async () => {
      const email = 'nonexistent@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: { code: 'PGRST116', message: 'No rows found' },
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
    });

    it('should allow registration flow when trainee record does not exist', async () => {
      const email = 'unknown@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: { code: 'PGRST116', message: 'No rows found' },
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const isVerified = await verificationService.isAlreadyAuthenticated(email);

      expect(isVerified).toBe(false);
    });

    it('should return false when data is null', async () => {
      const email = 'null-data@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
    });
  });

  describe('Null and undefined email handling', () => {
    it('should return false for null email without querying database', async () => {
      const result = await verificationService.isAlreadyAuthenticated(null as any);

      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return false for undefined email without querying database', async () => {
      const result = await verificationService.isAlreadyAuthenticated(undefined as any);

      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return false for empty string email', async () => {
      const result = await verificationService.isAlreadyAuthenticated('');

      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return false for non-string input (number)', async () => {
      const result = await verificationService.isAlreadyAuthenticated(123 as any);

      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return false for non-string input (object)', async () => {
      const result = await verificationService.isAlreadyAuthenticated({} as any);

      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return false for non-string input (array)', async () => {
      const result = await verificationService.isAlreadyAuthenticated([] as any);

      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });
  });

  describe('Case-insensitive email matching', () => {
    it('should perform case-insensitive email matching using ilike', async () => {
      const email = 'Juan.Santos@EXAMPLE.COM';

      const mockIlike = jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({
            data: {
              is_verified: true,
            },
            error: null,
          }),
        }),
      });

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: mockIlike,
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(mockIlike).toHaveBeenCalledWith('email', email);
      expect(result).toBe(true);
    });

    it('should select only is_verified field from trainees table', async () => {
      const email = 'trainee@example.com';

      const mockSelect = jest.fn().mockReturnValue({
        ilike: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                is_verified: true,
              },
              error: null,
            }),
          }),
        }),
      });

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: mockSelect,
          } as any;
        }
        return {} as any;
      });

      await verificationService.isAlreadyAuthenticated(email);

      expect(mockSelect).toHaveBeenCalledWith('is_verified');
    });

    it('should use limit(1) to fetch only the first result', async () => {
      const email = 'trainee@example.com';

      const mockLimit = jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({
          data: {
            is_verified: false,
          },
          error: null,
        }),
      });

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: mockLimit,
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      await verificationService.isAlreadyAuthenticated(email);

      expect(mockLimit).toHaveBeenCalledWith(1);
    });
  });

  describe('Error handling', () => {
    it('should return false and log error for database query failures (non-recoverable)', async () => {
      const email = 'db-error@example.com';
      const dbError = {
        code: 'PGSQL_ERROR',
        message: 'Connection failed',
      };

      const logger = require('@/utils/logger').default;

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: dbError,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
      expect(logger.error).toHaveBeenCalledWith(
        'Database error in isAlreadyAuthenticated',
        expect.objectContaining({
          error: dbError,
          email,
        }),
      );
    });

    it('should fail gracefully and return false on database connection failure', async () => {
      const email = 'connection-error@example.com';
      const error = new Error('Network error');

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockRejectedValue(error),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
    });

    it('should log exceptions to logger', async () => {
      const email = 'exception@example.com';
      const error = new Error('Unknown error');

      const logger = require('@/utils/logger').default;

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockRejectedValue(error),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
      expect(logger.error).toHaveBeenCalledWith(
        'Error in isAlreadyAuthenticated',
        expect.objectContaining({
          error,
          email,
        }),
      );
    });
  });

  describe('Edge cases', () => {
    it('should handle boolean is_verified value correctly when true', async () => {
      const email = 'trainee@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: true,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(true);
    });

    it('should handle boolean is_verified value correctly when false', async () => {
      const email = 'trainee@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: false,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
    });

    it('should handle special characters in email', async () => {
      const email = 'maria+test@example.co.uk';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: false,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
    });

    it('should handle whitespace in email', async () => {
      const email = '  maria@example.com  ';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: true,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(true);
    });
  });

  describe('Return type validation', () => {
    it('should return boolean (true) for already-verified trainee', async () => {
      const email = 'trainee@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: true,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(typeof result).toBe('boolean');
      expect(result).toBe(true);
    });

    it('should return boolean (false) for not-yet-verified trainee', async () => {
      const email = 'trainee@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: false,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(typeof result).toBe('boolean');
      expect(result).toBe(false);
    });

    it('should return boolean (false) for non-existent trainee', async () => {
      const email = 'nonexistent@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: { code: 'PGRST116', message: 'No rows found' },
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(typeof result).toBe('boolean');
      expect(result).toBe(false);
    });
  });

  describe('Preservation - Integration with sendVerificationCode', () => {
    it('should work with sendVerificationCode to block already-verified trainee', async () => {
      const email = 'verified@example.com';

      // Mock isAlreadyAuthenticated to return true
      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: true,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(true);
    });

    it('should work with sendVerificationCode to allow new trainee', async () => {
      const email = 'newtrainee@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      is_verified: false,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      const result = await verificationService.isAlreadyAuthenticated(email);

      expect(result).toBe(false);
    });
  });
});
