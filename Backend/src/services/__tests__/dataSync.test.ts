import { DataSyncService } from '../dataSync';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { DatabaseError } from '@/lib/db';

// Mock the supabaseAdmin module
jest.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: jest.fn(),
  },
}));

describe('DataSyncService', () => {
  let service: DataSyncService;
  let mockFrom: any;

  beforeEach(() => {
    service = new DataSyncService();
    mockFrom = jest.fn();
    (supabaseAdmin.from as any) = mockFrom;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('syncTraineeProgramId', () => {
    const traineeId = 'trainee-123';
    const tenantId = 'tenant-456';

    it('should return updated: false when trainee does not exist', async () => {
      // Setup: trainee not found
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: [],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              maybeSingle: jest.fn().mockResolvedValueOnce({
                data: null,
                error: null,
              }),
            }),
          }),
        }),
      });

      const result = await service.syncTraineeProgramId(traineeId, tenantId);

      expect(result.updated).toBe(false);
      expect(result.oldProgramId).toBeNull();
      expect(result.newProgramId).toBeNull();
      expect(result.incompleteEnrollmentCount).toBe(0);
    });

    it('should set program_id to null when no incomplete enrollments exist', async () => {
      // Setup: trainee exists with program_id='prog-1', but no incomplete enrollments
      const existingProgramId = 'prog-1';

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: [],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              maybeSingle: jest.fn().mockResolvedValueOnce({
                data: { id: traineeId, program_id: existingProgramId },
                error: null,
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockResolvedValueOnce({
              error: null,
            }),
          }),
        }),
      });

      const result = await service.syncTraineeProgramId(traineeId, tenantId);

      expect(result.updated).toBe(true);
      expect(result.oldProgramId).toBe(existingProgramId);
      expect(result.newProgramId).toBeNull();
      expect(result.incompleteEnrollmentCount).toBe(0);
    });

    it('should update program_id to latest incomplete enrollment when one exists', async () => {
      // Setup: trainee has stale program_id='prog-1', but has active enrollment in 'prog-2'
      const oldProgramId = 'prog-1';
      const newProgramId = 'prog-2';

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: [
                    { id: 'enroll-1', program_id: newProgramId, status: 'active', created_at: '2024-01-02' },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              maybeSingle: jest.fn().mockResolvedValueOnce({
                data: { id: traineeId, program_id: oldProgramId },
                error: null,
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockResolvedValueOnce({
              error: null,
            }),
          }),
        }),
      });

      const result = await service.syncTraineeProgramId(traineeId, tenantId);

      expect(result.updated).toBe(true);
      expect(result.oldProgramId).toBe(oldProgramId);
      expect(result.newProgramId).toBe(newProgramId);
      expect(result.incompleteEnrollmentCount).toBe(1);
    });

    it('should not update when program_id is already in sync', async () => {
      // Setup: trainee program_id already matches the incomplete enrollment
      const programId = 'prog-1';

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: [
                    { id: 'enroll-1', program_id: programId, status: 'active', created_at: '2024-01-02' },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              maybeSingle: jest.fn().mockResolvedValueOnce({
                data: { id: traineeId, program_id: programId },
                error: null,
              }),
            }),
          }),
        }),
      });

      const result = await service.syncTraineeProgramId(traineeId, tenantId);

      expect(result.updated).toBe(false);
      expect(result.oldProgramId).toBe(programId);
      expect(result.newProgramId).toBe(programId);
      expect(result.incompleteEnrollmentCount).toBe(1);
    });

    it('should use the latest incomplete enrollment when multiple exist', async () => {
      // Setup: trainee has multiple incomplete enrollments (shouldn't happen, but defensive)
      const latestProgramId = 'prog-latest';
      const oldestProgramId = 'prog-oldest';

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: [
                    { id: 'enroll-2', program_id: latestProgramId, status: 'active', created_at: '2024-01-02' },
                    { id: 'enroll-1', program_id: oldestProgramId, status: 'enrolled', created_at: '2024-01-01' },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              maybeSingle: jest.fn().mockResolvedValueOnce({
                data: { id: traineeId, program_id: 'stale-prog' },
                error: null,
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockResolvedValueOnce({
              error: null,
            }),
          }),
        }),
      });

      const result = await service.syncTraineeProgramId(traineeId, tenantId);

      expect(result.updated).toBe(true);
      expect(result.newProgramId).toBe(latestProgramId); // Should use the first one (latest)
      expect(result.incompleteEnrollmentCount).toBe(2);
    });

    it('should handle enrollment query errors gracefully', async () => {
      // Setup: enrollments query fails
      const queryError = { message: 'Database connection failed', code: 'PGSQL_ERROR' };

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: null,
                  error: queryError,
                }),
              }),
            }),
          }),
        }),
      });

      await expect(service.syncTraineeProgramId(traineeId, tenantId)).rejects.toThrow(DatabaseError);
    });

    it('should handle trainee lookup errors gracefully', async () => {
      // Setup: trainee query fails
      const queryError = { message: 'Database connection failed', code: 'PGSQL_ERROR' };

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: [],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              maybeSingle: jest.fn().mockResolvedValueOnce({
                data: null,
                error: queryError,
              }),
            }),
          }),
        }),
      });

      await expect(service.syncTraineeProgramId(traineeId, tenantId)).rejects.toThrow(DatabaseError);
    });

    it('should handle update errors gracefully', async () => {
      // Setup: update fails
      const updateError = { message: 'Update failed', code: 'PGSQL_ERROR' };

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              in: jest.fn().mockReturnValueOnce({
                order: jest.fn().mockResolvedValueOnce({
                  data: [],
                  error: null,
                }),
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockReturnValueOnce({
              maybeSingle: jest.fn().mockResolvedValueOnce({
                data: { id: traineeId, program_id: 'prog-1' },
                error: null,
              }),
            }),
          }),
        }),
      });

      mockFrom.mockReturnValueOnce({
        update: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockReturnValueOnce({
            eq: jest.fn().mockResolvedValueOnce({
              error: updateError,
            }),
          }),
        }),
      });

      await expect(service.syncTraineeProgramId(traineeId, tenantId)).rejects.toThrow(DatabaseError);
    });
  });

  describe('syncAllTraineeProgramIds', () => {
    const tenantId = 'tenant-456';

    it('should handle empty trainee list gracefully', async () => {
      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockResolvedValueOnce({
            data: [],
            error: null,
          }),
        }),
      });

      const result = await service.syncAllTraineeProgramIds(tenantId);

      expect(result.totalTrainees).toBe(0);
      expect(result.synced).toBe(0);
      expect(result.skipped).toBe(0);
      expect(result.errors.length).toBe(0);
    });

    it('should perform dry run without making updates', async () => {
      const traineeIds = ['trainee-1', 'trainee-2'];

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockResolvedValueOnce({
            data: traineeIds.map((id) => ({ id })),
            error: null,
          }),
        }),
      });

      const result = await service.syncAllTraineeProgramIds(tenantId, { dryRun: true });

      expect(result.totalTrainees).toBe(2);
      expect(result.synced).toBe(0);
      expect(result.skipped).toBe(2); // Both skipped due to dry run
      expect(result.errors.length).toBe(0);
    });

    it('should report progress via callback', async () => {
      const traineeIds = Array.from({ length: 5 }, (_, i) => `trainee-${i + 1}`);
      const progressCallback = jest.fn();

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockResolvedValueOnce({
            data: traineeIds.map((id) => ({ id })),
            error: null,
          }),
        }),
      });

      // Mock individual syncTraineeProgramId calls
      service.syncTraineeProgramId = jest.fn().mockResolvedValue({
        updated: false,
        oldProgramId: null,
        newProgramId: null,
        incompleteEnrollmentCount: 0,
      });

      const result = await service.syncAllTraineeProgramIds(tenantId, {
        batchSize: 2,
        onProgress: progressCallback,
      });

      expect(result.totalTrainees).toBe(5);
      expect(progressCallback).toHaveBeenCalled();
    });

    it('should continue on individual trainee sync failures', async () => {
      const traineeIds = [
        { id: 'trainee-1' },
        { id: 'trainee-2' },
        { id: 'trainee-3' },
      ];

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockResolvedValueOnce({
            data: traineeIds,
            error: null,
          }),
        }),
      });

      // Mock individual syncTraineeProgramId calls with one failure
      service.syncTraineeProgramId = jest
        .fn()
        .mockResolvedValueOnce({
          updated: true,
          oldProgramId: 'prog-1',
          newProgramId: null,
          incompleteEnrollmentCount: 0,
        })
        .mockRejectedValueOnce(new Error('Sync failed for trainee-2'))
        .mockResolvedValueOnce({
          updated: false,
          oldProgramId: null,
          newProgramId: null,
          incompleteEnrollmentCount: 0,
        });

      const result = await service.syncAllTraineeProgramIds(tenantId, { dryRun: false });

      expect(result.totalTrainees).toBe(3);
      expect(result.synced).toBe(1);
      expect(result.skipped).toBe(1);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].traineeId).toBe('trainee-2');
    });

    it('should throw on critical errors', async () => {
      const queryError = { message: 'Database connection failed', code: 'PGSQL_ERROR' };

      mockFrom.mockReturnValueOnce({
        select: jest.fn().mockReturnValueOnce({
          eq: jest.fn().mockResolvedValueOnce({
            data: null,
            error: queryError,
          }),
        }),
      });

      await expect(service.syncAllTraineeProgramIds(tenantId)).rejects.toThrow(DatabaseError);
    });
  });
});
