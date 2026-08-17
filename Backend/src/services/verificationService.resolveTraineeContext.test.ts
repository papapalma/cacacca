/**
 * Unit Tests for resolveTraineeContext Helper Method
 * ===================================================
 * 
 * **Validates: Requirements 2.1, 2.2**
 * 
 * Tests the trainee context resolution helper method that:
 * - Queries trainees table with case-insensitive email matching
 * - Returns {traineeId, isVerified} tuple for found trainees
 * - Returns null for non-existent trainees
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

describe('VerificationService - resolveTraineeContext Helper', () => {
  let verificationService: VerificationService;
  const mockSupabaseAdmin = supabaseAdmin as jest.Mocked<typeof supabaseAdmin>;

  beforeEach(() => {
    jest.clearAllMocks();
    verificationService = new VerificationService();
  });

  describe('Successful trainee lookups', () => {
    it('should resolve trainee context for existing trainee with is_verified=false', async () => {
      const email = 'maria.santos@example.com';
      const traineeId = 'trainee-uuid-123';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: traineeId,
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(result).toEqual({
        traineeId,
        isVerified: false,
      });
    });

    it('should resolve trainee context for already-verified trainee with is_verified=true', async () => {
      const email = 'juan.santos@example.com';
      const traineeId = 'trainee-uuid-456';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: traineeId,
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(result).toEqual({
        traineeId,
        isVerified: true,
      });
    });

    it('should perform case-insensitive email matching using ilike', async () => {
      const email = 'Maria.Santos@EXAMPLE.COM';
      const traineeId = 'trainee-uuid-789';

      const mockIlike = jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({
            data: {
              id: traineeId,
              is_verified: false,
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(mockIlike).toHaveBeenCalledWith('email', email);
      expect(result).toEqual({
        traineeId,
        isVerified: false,
      });
    });

    it('should select only id and is_verified fields from trainees table', async () => {
      const email = 'trainee@example.com';
      const traineeId = 'trainee-uuid-select';

      const mockSelect = jest.fn().mockReturnValue({
        ilike: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({
              data: {
                id: traineeId,
                is_verified: false,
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

      await verificationService.resolveTraineeContext(email);

      expect(mockSelect).toHaveBeenCalledWith('id, is_verified');
    });

    it('should use limit(1) to fetch only the first result', async () => {
      const email = 'trainee@example.com';
      const traineeId = 'trainee-uuid-limit';

      const mockLimit = jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({
          data: {
            id: traineeId,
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

      await verificationService.resolveTraineeContext(email);

      expect(mockLimit).toHaveBeenCalledWith(1);
    });

    it('should call single() to get exactly one result', async () => {
      const email = 'trainee@example.com';
      const traineeId = 'trainee-uuid-single';

      const mockSingle = jest.fn().mockResolvedValue({
        data: {
          id: traineeId,
          is_verified: false,
        },
        error: null,
      });

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: mockSingle,
                }),
              }),
            }),
          } as any;
        }
        return {} as any;
      });

      await verificationService.resolveTraineeContext(email);

      expect(mockSingle).toHaveBeenCalled();
    });
  });

  describe('Trainee not found cases', () => {
    it('should return null when trainee does not exist (PGRST116 error)', async () => {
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(result).toBeNull();
    });

    it('should return null when data is null (even with no error)', async () => {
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(result).toBeNull();
    });
  });

  describe('Null and undefined email handling', () => {
    it('should return null for null email without querying database', async () => {
      const result = await verificationService.resolveTraineeContext(null as any);

      expect(result).toBeNull();
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return null for undefined email without querying database', async () => {
      const result = await verificationService.resolveTraineeContext(undefined as any);

      expect(result).toBeNull();
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return null for empty string email', async () => {
      const result = await verificationService.resolveTraineeContext('');

      expect(result).toBeNull();
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return null for non-string input (number)', async () => {
      const result = await verificationService.resolveTraineeContext(123 as any);

      expect(result).toBeNull();
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    it('should return null for non-string input (object)', async () => {
      const result = await verificationService.resolveTraineeContext({} as any);

      expect(result).toBeNull();
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });
  });

  describe('Error handling', () => {
    it('should throw error for actual database errors (not PGRST116)', async () => {
      const email = 'db-error@example.com';
      const dbError = {
        code: 'PGSQL_ERROR',
        message: 'Connection failed',
      };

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

      await expect(verificationService.resolveTraineeContext(email)).rejects.toThrow(
        'Failed to resolve trainee context',
      );
    });

    it('should throw error when database connection fails', async () => {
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

      await expect(verificationService.resolveTraineeContext(email)).rejects.toThrow(error);
    });

    it('should log database errors to logger', async () => {
      const email = 'log-error@example.com';
      const dbError = {
        code: 'TIMEOUT',
        message: 'Query timeout',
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

      try {
        await verificationService.resolveTraineeContext(email);
      } catch {
        // Expected to throw
      }

      expect(logger.error).toHaveBeenCalledWith(
        'Database error in resolveTraineeContext',
        expect.objectContaining({
          error: dbError,
          email,
        }),
      );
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

      try {
        await verificationService.resolveTraineeContext(email);
      } catch {
        // Expected to throw
      }

      expect(logger.error).toHaveBeenCalledWith(
        'Error in resolveTraineeContext',
        expect.objectContaining({
          error,
          email,
        }),
      );
    });
  });

  describe('Edge cases', () => {
    it('should handle trainee with whitespace in email', async () => {
      const email = '  maria.santos@example.com  ';
      const traineeId = 'trainee-uuid-whitespace';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: traineeId,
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

      // The method should pass the email as-is (trimming would be caller's responsibility)
      const result = await verificationService.resolveTraineeContext(email);

      expect(result).toEqual({
        traineeId,
        isVerified: false,
      });
    });

    it('should handle special characters in email', async () => {
      const email = 'maria+test@example.co.uk';
      const traineeId = 'trainee-uuid-special';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: traineeId,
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(result).toEqual({
        traineeId,
        isVerified: false,
      });
    });

    it('should handle trainee ID returned as UUID string', async () => {
      const email = 'trainee@example.com';
      const traineeId = '550e8400-e29b-41d4-a716-446655440000'; // RFC 4122 UUID

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: traineeId,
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(result?.traineeId).toBe(traineeId);
    });
  });

  describe('Return type validation', () => {
    it('should return object with traineeId and isVerified keys when trainee found', async () => {
      const email = 'trainee@example.com';
      const traineeId = 'trainee-uuid-keys';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: traineeId,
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(result).toHaveProperty('traineeId');
      expect(result).toHaveProperty('isVerified');
      expect(Object.keys(result!)).toEqual(['traineeId', 'isVerified']);
    });

    it('should return boolean value for isVerified', async () => {
      const email = 'trainee@example.com';
      const traineeId = 'trainee-uuid-boolean';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'trainees') {
          return {
            select: jest.fn().mockReturnValue({
              ilike: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: {
                      id: traineeId,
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

      const result = await verificationService.resolveTraineeContext(email);

      expect(typeof result?.isVerified).toBe('boolean');
      expect(result?.isVerified).toBe(true);
    });
  });
});
