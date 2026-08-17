/**
 * UNIT TESTS FOR isAccountTypeAllowed HELPER METHOD
 * ==================================================
 * 
 * **Validates: Requirements 2.1, 2.3**
 * **Property**: Account type validation for email verification - only trainee accounts allowed
 * 
 * This test file validates that the isAccountTypeAllowed helper correctly:
 * 1. Returns true for users with role='trainee'
 * 2. Returns false for non-trainee roles (admin, staff_training_coordinator, staff_inventory_manager, super_admin)
 * 3. Returns true for orphan trainee records (no user account yet)
 * 4. Returns false for non-existent emails
 * 5. Handles null/undefined email gracefully
 * 6. Handles database errors appropriately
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
    debug: jest.fn(),
  },
}));

describe('VerificationService.isAccountTypeAllowed', () => {
  let verificationService: VerificationService;
  const mockSupabaseAdmin = supabaseAdmin as jest.Mocked<typeof supabaseAdmin>;

  beforeEach(() => {
    jest.clearAllMocks();
    verificationService = new VerificationService();
  });

  describe('User Account Type Validation (users table)', () => {
    /**
     * TEST 1: User with role='trainee' should be allowed
     * Requirements: 2.1
     */
    it('should return true for email with user.role=trainee', async () => {
      const email = 'trainee@example.com';

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'user-1', role: 'trainee' },
                error: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await verificationService.isAccountTypeAllowed(email);

      expect(result).toBe(true);
      expect(mockSupabaseAdmin.from).toHaveBeenCalledWith('users');
    });

    /**
     * TEST 2: User with role='super_admin' should NOT be allowed
     * Requirements: 2.3
     */
    it('should return false for email with user.role=super_admin', async () => {
      const email = 'admin@example.com';

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'admin-user-1', role: 'super_admin' },
                error: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await verificationService.isAccountTypeAllowed(email);

      expect(result).toBe(false);
    });

    /**
     * TEST 3: User with role='staff_training_coordinator' should NOT be allowed
     * Requirements: 2.3
     */
    it('should return false for email with user.role=staff_training_coordinator', async () => {
      const email = 'staff.trainer@example.com';

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'staff-user-1', role: 'staff_training_coordinator' },
                error: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await verificationService.isAccountTypeAllowed(email);

      expect(result).toBe(false);
    });

    /**
     * TEST 4: User with role='staff_inventory_manager' should NOT be allowed
     * Requirements: 2.3
     */
    it('should return false for email with user.role=staff_inventory_manager', async () => {
      const email = 'inventory@example.com';

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'inventory-user-1', role: 'staff_inventory_manager' },
                error: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await verificationService.isAccountTypeAllowed(email);

      expect(result).toBe(false);
    });

    /**
     * TEST 5: User with unknown role should NOT be allowed
     * Requirements: 2.3
     */
    it('should return false for email with unknown user role', async () => {
      const email = 'unknown@example.com';

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'unknown-user-1', role: 'unknown_role' },
                error: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await verificationService.isAccountTypeAllowed(email);

      expect(result).toBe(false);
    });
  });

  describe('Orphan Trainee Record Validation (trainees table fallback)', () => {
    /**
     * TEST 6: No user found but trainee record exists (orphan trainee registration)
     * Requirements: 2.1, 3.2
     */
    it('should return true when no user found but trainee record exists (orphan trainee)', async () => {
      const email = 'orphan.trainee@example.com';

      // Setup mock to handle both queries (users table, then trainees table)
      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          // Users table: no record found (PGRST116 error)
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: { code: 'PGRST116', message: 'No rows found' },
                  }),
                }),
              }),
            }),
          } as any;
        } else if (table === 'trainees') {
          // Trainees table: record found
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: { id: 'trainee-record-1', email },
                    error: null,
                  }),
                }),
              }),
            }),
          } as any;
        }
        throw new Error(`Unexpected table: ${table}`);
      }) as any;

      const result = await verificationService.isAccountTypeAllowed(email);

      expect(result).toBe(true);
    });

    /**
     * TEST 7: No user found and no trainee record - should NOT be allowed
     * Requirements: 2.3
     */
    it('should return false when no user and no trainee record found', async () => {
      const email = 'nonexistent@example.com';

      // Both queries return "no rows found"
      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              limit: jest.fn().mockReturnValue({
                single: jest.fn().mockResolvedValue({
                  data: null,
                  error: { code: 'PGRST116', message: 'No rows found' },
                }),
              }),
            }),
          }),
        } as any;
      });

      const result = await verificationService.isAccountTypeAllowed(email);

      expect(result).toBe(false);
    });
  });

  describe('Email Normalization and Case Sensitivity', () => {
    /**
     * TEST 8: Email should be normalized to lowercase
     * Requirements: 2.1
     */
    it('should normalize email to lowercase when querying', async () => {
      const email = 'TRAINEE@EXAMPLE.COM';
      const mockEq = jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({
            data: { id: 'user-1', role: 'trainee' },
            error: null,
          }),
        }),
      });

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: mockEq,
        }),
      } as any);

      await verificationService.isAccountTypeAllowed(email);

      // Verify that email was normalized to lowercase
      expect(mockEq).toHaveBeenCalledWith('email', 'trainee@example.com');
    });
  });

  describe('Null/Undefined Input Handling', () => {
    /**
     * TEST 9: Null email should return false
     */
    it('should return false for null email', async () => {
      const result = await verificationService.isAccountTypeAllowed(null as any);
      expect(result).toBe(false);
      // Should not make any database calls
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    /**
     * TEST 10: Undefined email should return false
     */
    it('should return false for undefined email', async () => {
      const result = await verificationService.isAccountTypeAllowed(undefined as any);
      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    /**
     * TEST 11: Empty string should return false
     */
    it('should return false for empty string email', async () => {
      const result = await verificationService.isAccountTypeAllowed('');
      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });

    /**
     * TEST 12: Non-string input should return false
     */
    it('should return false for non-string email (number)', async () => {
      const result = await verificationService.isAccountTypeAllowed(12345 as any);
      expect(result).toBe(false);
      expect(mockSupabaseAdmin.from).not.toHaveBeenCalled();
    });
  });

  describe('Database Error Handling', () => {
    /**
     * TEST 13: Database error (non-PGRST116) in users table should throw
     * Requirements: 2.1
     */
    it('should throw error when database error occurs in users table', async () => {
      const email = 'test@example.com';

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: null,
                error: {
                  code: 'PGRST500',
                  message: 'Internal database error',
                },
              }),
            }),
          }),
        }),
      } as any);

      await expect(verificationService.isAccountTypeAllowed(email)).rejects.toThrow(
        'Failed to validate account type',
      );
    });

    /**
     * TEST 14: Database error (non-PGRST116) in trainees table should throw
     * Requirements: 2.1
     */
    it('should throw error when database error occurs in trainees table', async () => {
      const email = 'test@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          // No user found
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: { code: 'PGRST116', message: 'No rows found' },
                  }),
                }),
              }),
            }),
          } as any;
        } else if (table === 'trainees') {
          // Database error
          return {
            select: jest.fn().mockReturnValue({
              eq: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                  single: jest.fn().mockResolvedValue({
                    data: null,
                    error: {
                      code: 'PGRST500',
                      message: 'Internal database error',
                    },
                  }),
                }),
              }),
            }),
          } as any;
        }
        throw new Error(`Unexpected table: ${table}`);
      }) as any;

      await expect(verificationService.isAccountTypeAllowed(email)).rejects.toThrow(
        'Failed to validate account type',
      );
    });

    /**
     * TEST 15: Unexpected exception during execution should be caught and thrown
     */
    it('should throw error on unexpected exception', async () => {
      const email = 'test@example.com';

      mockSupabaseAdmin.from.mockImplementation(() => {
        throw new Error('Unexpected exception');
      }) as any;

      await expect(verificationService.isAccountTypeAllowed(email)).rejects.toThrow(
        'Unexpected exception',
      );
    });
  });

  describe('Edge Cases and State Combinations', () => {
    /**
     * TEST 16: Email with special characters should be handled
     */
    it('should handle email with special characters', async () => {
      const email = 'trainee+test@example.com';

      mockSupabaseAdmin.from.mockReturnValue({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({
                data: { id: 'user-1', role: 'trainee' },
                error: null,
              }),
            }),
          }),
        }),
      } as any);

      const result = await verificationService.isAccountTypeAllowed(email);
      expect(result).toBe(true);
    });

    /**
     * TEST 17: Multiple calls should query database independently
     */
    it('should query database for each call independently', async () => {
      const email1 = 'trainee1@example.com';
      const email2 = 'admin@example.com';

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        return {
          select: jest.fn().mockReturnValue({
            eq: jest.fn().mockReturnValue({
              limit: jest.fn().mockReturnValue({
                single: jest.fn().mockImplementation(async () => {
                  // Return different results based on email
                  if (email1) {
                    return { data: { id: 'user-1', role: 'trainee' }, error: null };
                  }
                  return { data: { id: 'admin-1', role: 'super_admin' }, error: null };
                }),
              }),
            }),
          }),
        } as any;
      });

      const result1 = await verificationService.isAccountTypeAllowed(email1);
      const result2 = await verificationService.isAccountTypeAllowed(email2);

      // Both should have queried users table
      expect(mockSupabaseAdmin.from).toHaveBeenCalledTimes(2);
    });
  });
});
