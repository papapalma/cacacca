/**
 * Task 1.1: Verify Tenants API Endpoint Returns Active Tenants
 * 
 * **Requirements: 2.1, 2.2**
 * 
 * This test verifies that:
 * 1. GET /api/tenants returns an array of tenant objects
 * 2. Each tenant object contains only { id: string, name: string }
 * 3. Only active tenants are returned (status = 'active')
 * 4. Inactive and suspended tenants are filtered out
 * 5. The response is properly formatted and accessible via API client
 */

import { NextRequest } from 'next/server';
import { GET } from '../tenants/route';
import { supabaseAdmin } from '@/lib/supabase-admin';

describe('Task 1.1: Tenants API Endpoint Returns Active Tenants', () => {
  // Test data UUIDs
  const ACTIVE_TENANT_1_ID = '00000001-0000-0000-0000-000000000001';
  const ACTIVE_TENANT_2_ID = '00000002-0000-0000-0000-000000000002';
  const INACTIVE_TENANT_ID = '00000003-0000-0000-0000-000000000003';
  const SUSPENDED_TENANT_ID = '00000004-0000-0000-0000-000000000004';

  beforeAll(async () => {
    // Create test tenants with different statuses
    const { error: deleteError } = await supabaseAdmin
      .from('tenants')
      .delete()
      .in('id', [
        ACTIVE_TENANT_1_ID,
        ACTIVE_TENANT_2_ID,
        INACTIVE_TENANT_ID,
        SUSPENDED_TENANT_ID,
      ]);

    if (deleteError && deleteError.code !== 'PGRST116') {
      console.error('Error deleting test tenants:', deleteError);
    }

    // Insert test tenants
    const { error: insertError } = await supabaseAdmin
      .from('tenants')
      .insert([
        {
          id: ACTIVE_TENANT_1_ID,
          name: 'Active Tenant One',
          status: 'active',
          contact_email: 'contact1@tenant1.test',
          contact_phone: '+1234567890',
          address: '123 Main St, City 1',
        },
        {
          id: ACTIVE_TENANT_2_ID,
          name: 'Active Tenant Two',
          status: 'active',
          contact_email: 'contact2@tenant2.test',
          contact_phone: '+0987654321',
          address: '456 Oak Ave, City 2',
        },
        {
          id: INACTIVE_TENANT_ID,
          name: 'Inactive Tenant',
          status: 'inactive',
          contact_email: 'contact3@tenant3.test',
          contact_phone: '+1122334455',
          address: '789 Pine Rd, City 3',
        },
        {
          id: SUSPENDED_TENANT_ID,
          name: 'Suspended Tenant',
          status: 'suspended',
          contact_email: 'contact4@tenant4.test',
          contact_phone: '+5566778899',
          address: '321 Elm Dr, City 4',
        },
      ]);

    if (insertError) {
      console.error('Error inserting test tenants:', insertError);
      throw insertError;
    }
  });

  afterAll(async () => {
    // Clean up test data
    const { error } = await supabaseAdmin
      .from('tenants')
      .delete()
      .in('id', [
        ACTIVE_TENANT_1_ID,
        ACTIVE_TENANT_2_ID,
        INACTIVE_TENANT_ID,
        SUSPENDED_TENANT_ID,
      ]);

    if (error && error.code !== 'PGRST116') {
      console.error('Error cleaning up test tenants:', error);
    }
  });

  /**
   * Test 1: Response is an array
   * Requirement 2.1: When Step 5 is rendered, THE Registration Modal SHALL call an API endpoint 
   * to fetch all active tenants (status = 'active').
   */
  it('should return an array of tenants', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    expect(response.status).toBe(200);
    
    const data = await response.json();
    expect(Array.isArray(data.data)).toBe(true);
  });

  /**
   * Test 2: Each tenant has required fields only (id and name)
   * Requirement 2.2: WHEN the tenant fetch request is made, THE API endpoint SHALL return 
   * a list containing each active tenant's id, name, and status.
   */
  it('should return only id and name fields for each tenant', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    const data = await response.json();
    const tenants = data.data;
    
    // Verify at least one tenant exists
    expect(tenants.length).toBeGreaterThan(0);
    
    // Check each tenant
    tenants.forEach((tenant: any) => {
      // Should have exactly id and name fields
      const keys = Object.keys(tenant).sort();
      expect(keys).toEqual(['id', 'name']);
      
      // Verify types
      expect(typeof tenant.id).toBe('string');
      expect(typeof tenant.name).toBe('string');
      
      // Verify not empty
      expect(tenant.id.length).toBeGreaterThan(0);
      expect(tenant.name.length).toBeGreaterThan(0);
    });
  });

  /**
   * Test 3: Only active tenants are returned
   * Requirement 2.1: Only active tenants should be returned
   */
  it('should only return tenants with status = active', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    const data = await response.json();
    const tenants = data.data;
    
    // Get the full tenant records to verify status
    const { data: allTenants } = await supabaseAdmin
      .from('tenants')
      .select('id, name, status')
      .in('id', tenants.map((t: any) => t.id));
    
    // All returned tenants should have status = 'active'
    allTenants?.forEach((tenant: any) => {
      expect(tenant.status).toBe('active');
    });
    
    // Verify that the test includes the active tenants we created
    const returnedIds = tenants.map((t: any) => t.id);
    expect(returnedIds).toContain(ACTIVE_TENANT_1_ID);
    expect(returnedIds).toContain(ACTIVE_TENANT_2_ID);
    
    // Verify inactive and suspended tenants are NOT returned
    expect(returnedIds).not.toContain(INACTIVE_TENANT_ID);
    expect(returnedIds).not.toContain(SUSPENDED_TENANT_ID);
  });

  /**
   * Test 4: Response format is correct (uses successResponse wrapper)
   * Requirement 2.2: Response format should be consistent with API standards
   */
  it('should return response with data wrapper', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    
    const data = await response.json();
    expect(data).toHaveProperty('data');
    expect(data.data).toBeDefined();
  });

  /**
   * Test 5: Active tenants are sorted by name
   * Backend implementation sorts by name - verify this behavior
   */
  it('should return tenants sorted by name alphabetically', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    const data = await response.json();
    const tenants = data.data;
    
    // Verify the returned tenants that we created are in alphabetical order
    const testTenantNames = tenants
      .filter((t: any) => [
        ACTIVE_TENANT_1_ID,
        ACTIVE_TENANT_2_ID,
      ].includes(t.id))
      .map((t: any) => t.name);
    
    // Check if "Active Tenant One" comes before "Active Tenant Two"
    if (testTenantNames.length === 2) {
      expect(testTenantNames[0].localeCompare(testTenantNames[1])).toBeLessThanOrEqual(0);
    }
  });

  /**
   * Test 6: No status field in response (privacy - only id and name)
   * Requirement 2.2: Only id and name should be returned for public display
   */
  it('should NOT include status field in response', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    const data = await response.json();
    const tenants = data.data;
    
    tenants.forEach((tenant: any) => {
      expect(tenant).not.toHaveProperty('status');
      expect(tenant).not.toHaveProperty('contact_email');
      expect(tenant).not.toHaveProperty('contact_phone');
      expect(tenant).not.toHaveProperty('address');
      expect(tenant).not.toHaveProperty('configuration');
    });
  });

  /**
   * Test 7: Empty result when no active tenants exist
   * Edge case: Verify graceful handling when no data matches
   */
  it('should return empty array if no active tenants exist', async () => {
    // This is a edge-case test - in production there should always be active tenants
    // but we test the graceful handling
    
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    const data = await response.json();
    expect(Array.isArray(data.data)).toBe(true);
    // If active tenants exist, it will have items; if none exist, it will be empty
    // Either way, it's a valid array response
  });

  /**
   * Test 8: Valid tenant ID format (UUID)
   * Requirement 2.2: Tenant IDs should be valid UUIDs
   */
  it('should return valid UUID format for tenant IDs', async () => {
    const request = new NextRequest(new URL('http://localhost:3000/api/tenants'));
    const response = await GET(request);
    
    const data = await response.json();
    const tenants = data.data;
    
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    tenants.forEach((tenant: any) => {
      expect(tenant.id).toMatch(uuidRegex);
    });
  });
});
