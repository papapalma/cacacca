/**
 * Integration tests for programs API endpoint tenant_id filtering
 *
 * Validates Requirements 3.1, 3.2:
 *   - 3.1 Programs filtered by tenant_id query parameter when provided
 *   - 3.2 Programs endpoint accepts ?tenant_id={id}&status=active format
 *
 * Tests verify that the GET /api/programs endpoint:
 * - Accepts tenant_id as a query parameter
 * - Filters programs by tenant_id
 * - Maintains status filtering when both parameters present
 * - Works for public requests (no JWT)
 */

import { NextRequest } from 'next/server';
import { generateToken } from '@/lib/auth/jwt';

// Mock the programService
jest.mock('@/services/programService', () => ({
  programService: {
    getAllPrograms: jest.fn(),
  },
}));

// Mock the tenantContext middleware
jest.mock('@/middleware/tenantContext', () => ({
  requireTenantContext: jest.fn(() => ({
    error: new Response('Unauthorized', { status: 401 }), // No JWT (public access)
    context: undefined,
  })),
}));

// Mock the supabaseAdmin for public tenant fallback
jest.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({
        data: { id: 'default-tenant-id' },
        error: null,
      }),
    })),
  },
}));

import { GET } from '../programs/route';
import { programService } from '@/services/programService';

describe('GET /api/programs - Tenant ID Filtering (Req 3.1, 3.2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('accepts tenant_id query parameter and passes to service', async () => {
    const mockPrograms = [
      {
        id: 'prog-1',
        name: 'Program A',
        tenant_id: 'tenant-001',
        status: 'active',
        start_date: new Date().toISOString(),
        end_date: new Date(Date.now() + 86400000).toISOString(),
        image_path: null,
        thumbnail_path: null,
      },
    ];

    (programService.getAllPrograms as jest.Mock).mockResolvedValue(mockPrograms);

    const url = new URL('http://localhost/api/programs?tenant_id=tenant-001&status=active');
    const req = new NextRequest(url);

    const response = await GET(req);
    const data = await response.json();

    expect(programService.getAllPrograms).toHaveBeenCalledWith({
      status: 'active',
      search: undefined,
      tenantId: 'tenant-001',
    });
    expect(response.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.data).toEqual(mockPrograms);
  });

  it('filters by tenant_id and status when both parameters provided', async () => {
    const mockPrograms = [
      {
        id: 'prog-1',
        name: 'Active Program',
        tenant_id: 'tenant-001',
        status: 'active',
        start_date: new Date().toISOString(),
        end_date: new Date(Date.now() + 86400000).toISOString(),
        image_path: null,
        thumbnail_path: null,
      },
    ];

    (programService.getAllPrograms as jest.Mock).mockResolvedValue(mockPrograms);

    const url = new URL(
      'http://localhost/api/programs?tenant_id=tenant-001&status=active'
    );
    const req = new NextRequest(url);

    await GET(req);

    expect(programService.getAllPrograms).toHaveBeenCalledWith({
      status: 'active',
      search: undefined,
      tenantId: 'tenant-001',
    });
  });

  it('supports search parameter alongside tenant_id', async () => {
    const mockPrograms = [];

    (programService.getAllPrograms as jest.Mock).mockResolvedValue(mockPrograms);

    const url = new URL(
      'http://localhost/api/programs?tenant_id=tenant-001&status=active&search=Leadership'
    );
    const req = new NextRequest(url);

    await GET(req);

    expect(programService.getAllPrograms).toHaveBeenCalledWith({
      status: 'active',
      search: 'Leadership',
      tenantId: 'tenant-001',
    });
  });

  it('handles missing tenant_id by using default tenant', async () => {
    const mockPrograms = [];

    (programService.getAllPrograms as jest.Mock).mockResolvedValue(mockPrograms);

    const url = new URL('http://localhost/api/programs?status=active');
    const req = new NextRequest(url);

    await GET(req);

    // Should use default tenant (from fallback logic)
    expect(programService.getAllPrograms).toHaveBeenCalled();
    const callArgs = (programService.getAllPrograms as jest.Mock).mock.calls[0][0];
    expect(callArgs.status).toBe('active');
    // tenantId should be set to default tenant
    expect(callArgs.tenantId).toBeDefined();
  });

  it('returns programs for specified tenant in correct response format', async () => {
    const mockPrograms = [
      {
        id: 'prog-1',
        name: 'Program A',
        tenant_id: 'tenant-001',
        status: 'active',
        start_date: '2024-01-01T00:00:00Z',
        end_date: '2024-12-31T23:59:59Z',
        image_path: null,
        thumbnail_path: null,
      },
    ];

    (programService.getAllPrograms as jest.Mock).mockResolvedValue(mockPrograms);

    const url = new URL('http://localhost/api/programs?tenant_id=tenant-001&status=active');
    const req = new NextRequest(url);

    const response = await GET(req);
    const data = await response.json();

    expect(Array.isArray(data.data)).toBe(true);
    expect(data.data.length).toBe(1);
    expect(data.data[0].id).toBe('prog-1');
    expect(data.data[0].tenant_id).toBe('tenant-001');
    expect(data.data[0].status).toBe('active');
  });

  it('supports endpoint URL format /api/programs?tenant_id={id}&status=active', async () => {
    const mockPrograms = [];

    (programService.getAllPrograms as jest.Mock).mockResolvedValue(mockPrograms);

    // Test the exact format mentioned in requirements
    const url = new URL('http://localhost/api/programs?tenant_id=uuid-12345&status=active');
    const req = new NextRequest(url);

    const response = await GET(req);

    expect(response.status).toBe(200);
    expect(programService.getAllPrograms).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'uuid-12345',
        status: 'active',
      })
    );
  });
});
