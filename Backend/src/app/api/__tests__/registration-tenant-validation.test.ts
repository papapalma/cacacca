/**
 * Task 1.4: Backend Registration Endpoint Tenant Validation
 * 
 * **Requirements: 4.2, 4.3**
 * 
 * This test verifies that:
 * 1. Registration endpoint validates tenant_id is present in request body
 * 2. Registration endpoint verifies tenant exists in the system
 * 3. Registration endpoint verifies tenant has status = 'active'
 * 4. Returns 400 error with message "Tenant selection is required." if validation fails
 * 5. Validates both missing tenant_id and invalid/inactive tenant cases
 */

import { POST } from '../registrations/route';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { NextRequest } from 'next/server';

describe('Task 1.4: Registration Endpoint Tenant Validation', () => {
  const ACTIVE_TENANT_ID = '10000001-0000-0000-0000-000000000001';
  const INACTIVE_TENANT_ID = '10000002-0000-0000-0000-000000000002';
  const NONEXISTENT_TENANT_ID = '99999999-9999-9999-9999-999999999999';
  const PROGRAM_ID = '20000001-0000-0000-0000-000000000001';

  // Valid registration data template
  const validRegistrationData = {
    username: 'testuser123',
    email: 'testuser@example.com',
    password: 'SecurePass123',
    first_name: 'John',
    last_name: 'Doe',
    middle_name: '',
    phone: '09123456789',
    sex: 'Male',
    birth_date: '1990-01-15',
    birth_place: 'Manila, Philippines',
    civil_status: 'Single',
    province: 'Metro Manila',
    municipality: 'Quezon City',
    barangay: 'Barangay 1',
    street: '123 Test Street',
    educational_attainment: 'High School',
    course: '',
    year_graduated: '',
    classification: 'Out-of-School Youth',
    employment_status: 'Unemployed',
    program_id: PROGRAM_ID,
    tenant_id: '', // Will be set in tests
  };

  // Helper function to create a mock NextRequest with proper headers
  const createMockRequest = (data: any): NextRequest => {
    const headers = new Map([
      ['content-type', 'application/json'],
      ['origin', 'http://localhost:3000'],
    ]);

    return {
      json: async () => data,
      url: 'http://localhost:3000/api/registrations',
      headers: {
        get: (key: string) => headers.get(key.toLowerCase()) || null,
      } as any,
    } as NextRequest;
  };

  beforeAll(async () => {
    // Clean up test data
    await supabaseAdmin
      .from('tenants')
      .delete()
      .in('id', [ACTIVE_TENANT_ID, INACTIVE_TENANT_ID]);

    // Create test tenants
    const { error: insertError } = await supabaseAdmin
      .from('tenants')
      .insert([
        {
          id: ACTIVE_TENANT_ID,
          name: 'Active Test Tenant',
          status: 'active',
          contact_email: 'contact@activetenant.test',
          contact_phone: '+1234567890',
          address: 'Test Address',
        },
        {
          id: INACTIVE_TENANT_ID,
          name: 'Inactive Test Tenant',
          status: 'inactive',
          contact_email: 'contact@inactivetenant.test',
          contact_phone: '+1234567890',
          address: 'Test Address',
        },
      ]);

    if (insertError) {
      console.error('Error creating test tenants:', insertError);
    }
  });

  afterAll(async () => {
    // Clean up test data
    await supabaseAdmin
      .from('tenants')
      .delete()
      .in('id', [ACTIVE_TENANT_ID, INACTIVE_TENANT_ID]);
  });

  describe('Requirement 4.2: tenant_id must be present in request body', () => {
    test('should return 400 with "Tenant selection is required." when tenant_id is missing', async () => {
      const requestData = {
        ...validRegistrationData,
        tenant_id: '', // Empty tenant_id
      };

      const mockRequest = createMockRequest(requestData);
      const response = await POST(mockRequest);
      const responseData = await response.json();

      expect(response.status).toBe(400);
      expect(responseData.error).toBe('Tenant selection is required.');
    });

    test('should return 400 with "Tenant selection is required." when tenant_id is null', async () => {
      const requestData = {
        ...validRegistrationData,
        tenant_id: null,
      };

      const mockRequest = createMockRequest(requestData);
      const response = await POST(mockRequest);
      const responseData = await response.json();

      expect(response.status).toBe(400);
      expect(responseData.error).toBe('Tenant selection is required.');
    });

    test('should return 400 with "Tenant selection is required." when tenant_id is undefined', async () => {
      const requestData = {
        ...validRegistrationData,
      };
      delete (requestData as any).tenant_id;

      const mockRequest = createMockRequest(requestData);
      const response = await POST(mockRequest);
      const responseData = await response.json();

      expect(response.status).toBe(400);
      expect(responseData.error).toBe('Tenant selection is required.');
    });
  });

  describe('Requirement 4.3: Verify tenant exists and has status = "active"', () => {
    test('should return 400 when tenant does not exist', async () => {
      const requestData = {
        ...validRegistrationData,
        tenant_id: NONEXISTENT_TENANT_ID,
      };

      const mockRequest = createMockRequest(requestData);
      const response = await POST(mockRequest);
      const responseData = await response.json();

      expect(response.status).toBe(400);
      expect(responseData.error).toBe('Tenant selection is required.');
    });

    test('should return 400 when tenant exists but status is not "active"', async () => {
      const requestData = {
        ...validRegistrationData,
        tenant_id: INACTIVE_TENANT_ID,
      };

      const mockRequest = createMockRequest(requestData);
      const response = await POST(mockRequest);
      const responseData = await response.json();

      expect(response.status).toBe(400);
      expect(responseData.error).toBe('Tenant selection is required.');
    });
  });

  describe('Error message consistency', () => {
    test('should always return the same error message for any tenant validation failure', async () => {
      const errorTestCases = [
        { tenant_id: '', description: 'missing tenant_id' },
        { tenant_id: NONEXISTENT_TENANT_ID, description: 'nonexistent tenant' },
        { tenant_id: INACTIVE_TENANT_ID, description: 'inactive tenant' },
      ];

      for (const testCase of errorTestCases) {
        const requestData = {
          ...validRegistrationData,
          tenant_id: testCase.tenant_id,
        };

        const mockRequest = createMockRequest(requestData);
        const response = await POST(mockRequest);
        const responseData = await response.json();

        expect(response.status).toBe(400);
        expect(responseData.error).toBe('Tenant selection is required.');
      }
    });
  });
});
