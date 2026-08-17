/**
 * BUG CONDITION EXPLORATION TEST
 * ==============================
 * 
 * **Validates: Requirements 1.1, 1.2, 1.3**
 * **Property 1: Bug Condition** - Email Verification Access Without Account Type Validation
 *
 * CRITICAL: This test MUST FAIL on unfixed code - failure confirms the bug exists.
 * DO NOT attempt to fix the test or the code when it fails.
 *
 * GOAL: Surface counterexamples that demonstrate:
 *   1. Non-trainee accounts (admin, staff) CAN request verification codes (BUG)
 *   2. Already-verified trainees (is_verified=true) CAN request codes (BUG)
 *   3. New trainees (is_verified=false) still work (CONTROL/NO-BUG)
 *
 * EXPECTED OUTCOME on UNFIXED code:
 *   - Non-trainee emails receive verification codes (should be rejected)
 *   - Already-verified trainees receive verification codes (should be skipped)
 *   - Test FAILS with counterexamples proving the bug exists
 */

import { VerificationService } from './verificationService';
import { supabaseAdmin } from '@/lib/supabase-admin';

// Mock dependencies
jest.mock('@/lib/supabase-admin');
jest.mock('./emailService', () => ({
  sendEmail: jest.fn().mockResolvedValue({ success: true }),
}));
jest.mock('./whatsappService', () => ({
  sendWhatsApp: jest.fn().mockResolvedValue({ success: true }),
}));
jest.mock('@/utils/logger', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const { sendEmail } = require('./emailService');
const { sendWhatsApp } = require('./whatsappService');

describe('Bug Condition Exploration: Email Verification Without Account Type Validation', () => {
  let verificationService: VerificationService;
  const mockSupabaseAdmin = supabaseAdmin as jest.Mocked<typeof supabaseAdmin>;

  beforeEach(() => {
    jest.clearAllMocks();
    verificationService = new VerificationService();
  });

  /**
   * SCENARIO 1: Non-Trainee Admin Account Requesting Verification
   * BUG: Admin should be REJECTED but current code ACCEPTS
   * Requirements: 1.1, 2.3
   */
  describe('Scenario 1: Non-Trainee Admin Account', () => {
    it('should NOT accept admin@example.com for verification (currently BUG - accepts it)', async () => {
      const email = 'admin@example.com';

      // Mock Supabase chain properly for all required methods
      const createMockChain = (data: any, error: any = null) => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
          ilike: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data, error }),
          }),
        }),
      });

      // Setup the mock for users table (admin user)
      const adminUserData = { id: 'admin-user-id', role: 'super_admin' };
      const verificationData = {
        id: 'verification-id',
        email,
        code: '123456',
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      };

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return createMockChain(adminUserData);
        } else if (table === 'email_verifications') {
          return createMockChain(verificationData);
        }
        return createMockChain(null);
      });

      // Should throw permission error for non-trainee account
      await expect(
        verificationService.sendVerificationCode({
          email,
          method: 'email',
          firstName: 'Admin',
        })
      ).rejects.toThrow('Email verification is only available for trainee accounts');

      // Email should NOT be sent
      expect(sendEmail).not.toHaveBeenCalled();

      console.log(
        '\n✅ FIXED: Admin Account Rejected\n',
        'Email:', email,
        '\nRole: super_admin',
        '\nExpected: REJECTED, Actual: REJECTED',
      );
    });
  });

  /**
   * SCENARIO 2: Staff Coordinator Requesting Verification
   * BUG: Staff should be REJECTED but current code ACCEPTS
   * Requirements: 1.1, 2.3
   */
  describe('Scenario 2: Staff Training Coordinator Account', () => {
    it('should NOT accept staff@example.com (staff_training_coordinator) for verification (currently BUG)', async () => {
      const email = 'staff@example.com';

      const createMockChain = (data: any, error: any = null) => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
          ilike: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data, error }),
          }),
        }),
      });

      // Mock user with staff_training_coordinator role
      const staffUserData = { id: 'staff-user-id', role: 'staff_training_coordinator' };
      
      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return createMockChain(staffUserData);
        }
        return createMockChain(null);
      });

      // Should throw permission error for non-trainee account
      await expect(
        verificationService.sendVerificationCode({
          email,
          method: 'email',
          firstName: 'Staff',
        })
      ).rejects.toThrow('Email verification is only available for trainee accounts');

      // Email should NOT be sent
      expect(sendEmail).not.toHaveBeenCalled();

      console.log(
        '\n✅ FIXED: Staff Coordinator Rejected\n',
        'Email:', email,
        '\nRole: staff_training_coordinator',
        '\nExpected: REJECTED, Actual: REJECTED',
      );
    });
  });

  /**
   * SCENARIO 3: Already-Verified Trainee Requesting New Code
   * BUG: Already-verified trainee should be SKIPPED but current code SENDS DUPLICATE CODE
   * Requirements: 1.2, 2.2
   */
  describe('Scenario 3: Already-Verified Trainee (is_verified=true)', () => {
    it('should NOT send verification to already-verified trainee juan.santos@example.com (currently BUG)', async () => {
      const email = 'juan.santos@example.com';

      const createMockChain = (data: any, error: any = null) => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
          ilike: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data, error }),
          }),
        }),
      });

      const traineeUserData = { id: 'trainee-user-id', role: 'trainee' };
      const traineeData = { id: 'trainee-id', is_verified: true };

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return createMockChain(traineeUserData);
        } else if (table === 'trainees') {
          return createMockChain(traineeData);
        }
        return createMockChain(null);
      });

      // Should return success response with "already verified" message (skipped)
      const result = await verificationService.sendVerificationCode({
        email,
        method: 'email',
        firstName: 'Juan',
      });

      // Verify it returns success with correct message
      expect(result.success).toBe(true);
      expect(result.message).toContain('already verified');

      // Email should NOT be sent
      expect(sendEmail).not.toHaveBeenCalled();

      console.log(
        '\n✅ FIXED: Already-Verified Trainee Skipped\n',
        'Email:', email,
        '\nis_verified: true',
        '\nMessage:', result.message,
        '\nExpected: SKIPPED, Actual: SKIPPED',
      );
    });
  });

  /**
   * SCENARIO 4: New Trainee Registration (CONTROL - Should Still Work)
   * NO BUG: New trainee with is_verified=false SHOULD receive verification code
   * Requirements: 3.1
   */
  describe('Scenario 4: New Trainee (is_verified=false) - CONTROL CASE', () => {
    it('should ACCEPT trainee@example.com for verification (correct behavior - no bug)', async () => {
      const email = 'trainee@example.com';

      const createMockChain = (data: any, error: any = null) => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
          ilike: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data, error }),
          }),
        }),
      });

      const traineeUserData = { id: 'trainee-user-id-new', role: 'trainee' };
      const traineeData = { id: 'trainee-id-new', is_verified: false };
      const verificationData = {
        id: 'verification-id-3',
        email,
        code: '222222',
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      };

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return createMockChain(traineeUserData);
        } else if (table === 'trainees') {
          return createMockChain(traineeData);
        } else if (table === 'email_verifications') {
          return createMockChain(verificationData);
        }
        return createMockChain(null);
      });

      // CORRECT BEHAVIOR: Accepts and sends (should pass on both unfixed and fixed code)
      const result = await verificationService.sendVerificationCode({
        email,
        method: 'email',
        firstName: 'Maria',
      });

      // Verify success
      expect(result.success).toBe(true);
      expect(sendEmail).toHaveBeenCalled();

      console.log(
        '\n✅ CONTROL CASE: New Trainee Accepted (CORRECT)\n',
        'Email:', email,
        '\nis_verified: false',
        '\nMessage:', result.message,
        '\nExpected: ACCEPTED, Actual: ACCEPTED',
      );
    });
  });

  /**
   * SCENARIO 5: Inventory Manager Attempting Verification
   * BUG: Inventory manager should be REJECTED
   * Requirements: 1.1, 2.3
   */
  describe('Scenario 5: Staff Inventory Manager Account', () => {
    it('should NOT accept inventory@example.com (staff_inventory_manager) for verification (currently BUG)', async () => {
      const email = 'inventory@example.com';

      const createMockChain = (data: any, error: any = null) => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
          ilike: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data, error }),
          }),
        }),
      });

      const inventoryUserData = { id: 'inventory-user-id', role: 'staff_inventory_manager' };

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return createMockChain(inventoryUserData);
        }
        return createMockChain(null);
      });

      // Should throw permission error for non-trainee account
      await expect(
        verificationService.sendVerificationCode({
          email,
          method: 'email',
          firstName: 'Inventory',
        })
      ).rejects.toThrow('Email verification is only available for trainee accounts');

      // Email should NOT be sent
      expect(sendEmail).not.toHaveBeenCalled();

      console.log(
        '\n✅ FIXED: Inventory Manager Rejected\n',
        'Email:', email,
        '\nRole: staff_inventory_manager',
        '\nExpected: REJECTED, Actual: REJECTED',
      );
    });
  });

  /**
   * SCENARIO 6: WhatsApp Channel - Already-Verified Trainee
   * BUG: Already-verified trainee should NOT receive WhatsApp code
   * Requirements: 1.2
   */
  describe('Scenario 6: Already-Verified Trainee via WhatsApp', () => {
    it('should NOT send WhatsApp to already-verified trainee (currently BUG)', async () => {
      const email = 'maria.santos@example.com';
      const phone = '+639123456789';

      const createMockChain = (data: any, error: any = null) => ({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
          ilike: jest.fn().mockReturnValue({
            limit: jest.fn().mockReturnValue({
              single: jest.fn().mockResolvedValue({ data, error }),
            }),
          }),
        }),
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data, error }),
          }),
        }),
      });

      const traineeUserData = { id: 'trainee-verified-id', role: 'trainee' };
      const traineeData = { id: 'trainee-verified-id-2', is_verified: true };

      mockSupabaseAdmin.from.mockImplementation((table: string) => {
        if (table === 'users') {
          return createMockChain(traineeUserData);
        } else if (table === 'trainees') {
          return createMockChain(traineeData);
        }
        return createMockChain(null);
      });

      // Should return success response with "already verified" message (skipped)
      const result = await verificationService.sendVerificationCode({
        email,
        phone,
        method: 'whatsapp',
        firstName: 'Maria',
      });

      // Verify it returns success with correct message
      expect(result.success).toBe(true);
      expect(result.message).toContain('already verified');

      // WhatsApp should NOT be sent
      expect(sendWhatsApp).not.toHaveBeenCalled();

      console.log(
        '\n✅ FIXED: Already-Verified Trainee WhatsApp Skipped\n',
        'Email:', email,
        '\nis_verified: true',
        '\nMethod: WhatsApp',
        '\nMessage:', result.message,
        '\nExpected: SKIPPED, Actual: SKIPPED',
      );
    });
  });
});

/**
 * EXPECTED TEST EXECUTION RESULTS ON UNFIXED CODE
 * =================================================
 *
 * When run on the UNFIXED code, the above test scenarios will produce:
 *
 * ✗ Scenario 1: Non-Trainee Admin
 *   Expected: to be rejected (fail test assertion)
 *   Actual: verification code sent (test fails - BUG FOUND)
 *   Counterexample: admin@example.com received code
 *
 * ✗ Scenario 2: Staff Coordinator
 *   Expected: to be rejected (fail test assertion)
 *   Actual: verification code sent (test fails - BUG FOUND)
 *   Counterexample: staff@example.com received code
 *
 * ✗ Scenario 3: Already-Verified Trainee
 *   Expected: to be skipped (fail test assertion)
 *   Actual: duplicate code sent (test fails - BUG FOUND)
 *   Counterexample: juan.santos@example.com got duplicate code
 *
 * ✓ Scenario 4: New Trainee (CONTROL)
 *   Expected: to be accepted (PASS - correct behavior)
 *   Actual: verification code sent (test passes)
 *
 * ✗ Scenario 5: Inventory Manager
 *   Expected: to be rejected (fail test assertion)
 *   Actual: verification code sent (test fails - BUG FOUND)
 *   Counterexample: inventory@example.com received code
 *
 * ✗ Scenario 6: Already-Verified WhatsApp
 *   Expected: to be skipped (fail test assertion)
 *   Actual: WhatsApp message sent (test fails - BUG FOUND)
 *   Counterexample: maria.santos@example.com got duplicate WhatsApp
 *
 * DOCUMENTED BUGS / COUNTEREXAMPLES:
 * ==================================
 * These failures prove the bug exists and demonstrate the requirement violations:
 *
 * Bug 1 (REQ 1.1): Non-trainee accounts can request verification
 *   - admin@example.com (super_admin role) received code
 *   - staff@example.com (staff_training_coordinator role) received code
 *   - inventory@example.com (staff_inventory_manager role) received code
 *
 * Bug 2 (REQ 1.2): Already-verified trainees can request duplicate codes
 *   - juan.santos@example.com (is_verified=true) received code
 *   - maria.santos@example.com (is_verified=true) received WhatsApp
 *
 * Bug 3 (REQ 1.3): No account type validation implemented
 *   - Service accepts any email without checking role or trainee status
 *   - No is_verified state checks exist
 */
