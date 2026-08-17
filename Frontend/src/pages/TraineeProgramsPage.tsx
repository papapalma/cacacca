import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import DashboardLayout from '../components/DashboardLayout';
import { Card, CardContent } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  GraduationCap,
  Calendar,
  CheckCircle2,
  User,
  Building2,
  Search,
  BookOpen,
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';
import programService from '../services/programService';
import registrationService from '../services/registrationService';
import api, { getThumbnailUrl } from '../services/api';
import logger from '../utils/logger';
import { ProgramCard } from '../components/programs/ProgramCard';

interface Program {
  id: string;
  name: string;
  description: string;
  start_date: string;
  end_date: string;
  status: string;
  instructor?: string | null;
  duration_weeks?: number;
  max_trainees?: number;
  thumbnail_path?: string;
  image_path?: string;
  icon?: string;
}

interface EnrollmentData {
  programId: string;
  isEnrolled: boolean;
  enrollmentStatus: 'accepting' | 'in-progress' | 'completed';
  enrollmentDate?: Date;
  graduatedDate?: Date;
}

const getIconComponent = (iconName?: string): React.ReactNode => {
  if (!iconName) return <GraduationCap className="size-5 text-primary" />;
  // Return a generic graduation cap since we don't have icon mapping
  return <GraduationCap className="size-5 text-primary" />;
};

export default function TraineeProgramsPage() {
  const { user } = useAuth();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [enrollmentData, setEnrollmentData] = useState<Map<string, EnrollmentData>>(new Map());
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProgram, setSelectedProgram] = useState<Program | null>(null);
  const [applyDialogOpen, setApplyDialogOpen] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    fetchPrograms();
  }, []);

  const fetchEnrollmentData = async (programList: Program[]) => {
    try {
      // Fetch trainee's enrollment status for all programs
      // This API endpoint should return enrollment data for all programs the trainee is enrolled in
      const response = await api.get('/trainees/me/enrollments');
      const enrollments = (response.data?.data || response.data) as any[];
      
      // Build a map of program ID to enrollment data
      const enrollmentMap = new Map<string, EnrollmentData>();
      
      // Initialize all programs as not enrolled
      programList.forEach(program => {
        enrollmentMap.set(program.id, {
          programId: program.id,
          isEnrolled: false,
          enrollmentStatus: 'accepting',
        });
      });

      // Update with actual enrollment data
      enrollments.forEach((enrollment: any) => {
        const programId = enrollment.program_id;
        if (enrollmentMap.has(programId)) {
          // Map enrollment API status to button state values
          const mappedStatus: 'accepting' | 'in-progress' | 'completed' = 
            enrollment.status === 'completed' ? 'completed' : (enrollment.status ? 'in-progress' : 'accepting');
          
          enrollmentMap.set(programId, {
            programId,
            isEnrolled: true,
            enrollmentStatus: mappedStatus,
            enrollmentDate: enrollment.enrollment_date ? new Date(enrollment.enrollment_date) : undefined,
            graduatedDate: enrollment.completed_date ? new Date(enrollment.completed_date) : undefined,
          });
        }
      });

      setEnrollmentData(enrollmentMap);
    } catch (error) {
      logger.error('Failed to fetch enrollment data', { error });
      // Continue without enrollment data rather than blocking the page
      // Initialize all programs as not enrolled with accepting status
      const enrollmentMap = new Map<string, EnrollmentData>();
      programList.forEach(program => {
        enrollmentMap.set(program.id, {
          programId: program.id,
          isEnrolled: false,
          enrollmentStatus: 'accepting',
        });
      });
      setEnrollmentData(enrollmentMap);
    }
  };

  const fetchPrograms = async () => {
    try {
      setLoading(true);
      const response = await programService.getPrograms({ status: 'active' });
      const programsArray = response.data || [];
      // Map API response to include thumbnail data
      const mappedPrograms: Program[] = programsArray.map((serviceProgram: any) => ({
        id: serviceProgram.id,
        name: serviceProgram.name,
        description: serviceProgram.description || '',
        start_date: serviceProgram.start_date,
        end_date: serviceProgram.end_date,
        status: serviceProgram.status,
        instructor: serviceProgram.instructor,
        duration_weeks: serviceProgram.duration_weeks,
        max_trainees: serviceProgram.max_trainees,
        thumbnail_path: serviceProgram.thumbnail_path,
        image_path: serviceProgram.image_path,
        icon: serviceProgram.icon || 'GraduationCap',
      }));
      setPrograms(mappedPrograms);
      
      // Fetch enrollment data after programs are loaded
      await fetchEnrollmentData(mappedPrograms);
    } catch (error) {
      logger.error('Failed to fetch programs', { error });
      toast.error('Failed to load programs');
    } finally {
      setLoading(false);
    }
  };

  const getCachebustedImageUrl = (baseUrl: string) => {
    if (!baseUrl) return baseUrl;
    const separator = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${separator}t=${Date.now()}`;
  };

  const handleApply = async () => {
    if (!selectedProgram) return;
    setApplying(true);
    try {
      // Fetch the trainee's own profile to get their existing details
      const profileRes = await api.get('/trainees/me');
      const trainee = profileRes.data as any;

      if (!trainee) {
        toast.error('Could not load your trainee profile. Please contact staff.');
        return;
      }

      // Submit a pending registration (application) to the chosen program
      // using the trainee's existing profile data
      const registrationData = {
        username:               trainee.qr_code || `trainee_${trainee.id.slice(0, 8)}`,
        email:                  trainee.email,
        password:               '',          // empty — trainee already has an account
        first_name:             trainee.first_name,
        last_name:              trainee.last_name,
        middle_name:            trainee.middle_name || '',
        phone:                  trainee.phone,
        sex:                    trainee.sex,
        birth_date:             trainee.birth_date,
        birth_place:            trainee.birth_place,
        civil_status:           trainee.civil_status,
        province:               trainee.province,
        municipality:           trainee.municipality,
        barangay:               trainee.barangay,
        street:                 trainee.street,
        educational_attainment: trainee.educational_attainment,
        course:                 trainee.course || '',
        year_graduated:         trainee.year_graduated || '',
        classification:         trainee.classification || 'Unemployed', // Ensure non-empty for validation
        disability:             trainee.disability || null,
        employment_status:      trainee.employment_status,
        program_id:             selectedProgram.id,
        tenant_id:              trainee.tenant_id,
      };

      console.log('[TraineeProgramsPage] Submitting registration with data:', registrationData);

      await registrationService.submitRegistration(registrationData, true); // true = existing trainee

      // Update enrollment state for this program
      const updatedEnrollment: EnrollmentData = {
        programId: selectedProgram.id,
        isEnrolled: true,
        enrollmentStatus: 'in-progress',
        enrollmentDate: new Date(),
      };
      setEnrollmentData(prev => new Map(prev).set(selectedProgram.id, updatedEnrollment));

      toast.success('Application submitted!', {
        description: `Your application for "${selectedProgram.name}" has been submitted for staff review.`,
      });
      setApplyDialogOpen(false);
      setSelectedProgram(null);
    } catch (error: any) {
      // Handle 409 Conflict (incomplete enrollment)
      if (error.response?.status === 409) {
        const conflictMessage = error.response?.data?.error || 
          'You are already enrolled in an incomplete program. Please complete or drop your current program before applying to a new one.';
        toast.error('Cannot Apply', {
          description: conflictMessage,
        });
        console.warn('[TraineeProgramsPage] Conflict error (409):', conflictMessage);
      } else {
        // Handle other errors
        toast.error(error?.message || 'Failed to submit application');
        console.error('[TraineeProgramsPage] Error submitting registration:', error);
      }
    } finally {
      setApplying(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const filteredPrograms = programs.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <DashboardLayout title="Available Programs">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h2 className="flex items-center gap-2">
            <GraduationCap className="size-6" />
            Available Programs
            {user?.tenantName && (
              <Badge variant="outline" className="text-xs font-normal">
                <Building2 className="mr-1 size-3" />
                {user.tenantName}
              </Badge>
            )}
          </h2>
          <p className="text-muted-foreground">
            Browse and apply for training programs offered by {user?.tenantName || 'your organization'}
          </p>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search programs..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Programs Grid */}
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i}>
                <Skeleton className="h-48 w-full" />
                <CardContent className="p-6 space-y-3">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-9 w-full mt-4" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredPrograms.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <BookOpen className="mb-4 size-12 text-muted-foreground" />
              <p className="text-muted-foreground">
                {searchQuery ? 'No programs match your search' : 'No active programs available'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPrograms.map((program) => {
              const IconComponent = getIconComponent(program.icon);
              const photoUrl = getThumbnailUrl(program.thumbnail_path || program.image_path);
              const enrollment = enrollmentData.get(program.id);
              
              return (
                <ProgramCard
                  key={program.id}
                  program={{
                    id: program.id,
                    name: program.name,
                    description: program.description,
                    start_date: program.start_date,
                    end_date: program.end_date,
                    status: program.status,
                    instructor: program.instructor,
                    duration_weeks: program.duration_weeks,
                    max_trainees: program.max_trainees,
                    thumbnail_path: program.thumbnail_path,
                    image_path: program.image_path,
                    icon: IconComponent,
                  }}
                  photoUrl={photoUrl ? getCachebustedImageUrl(photoUrl) : undefined}
                  isEnrolled={enrollment?.isEnrolled || false}
                  enrollmentStatus={enrollment?.enrollmentStatus || 'accepting'}
                  enrollmentDate={enrollment?.enrollmentDate}
                  graduatedDate={enrollment?.graduatedDate}
                  onEnroll={() => {
                    setSelectedProgram(program);
                    setApplyDialogOpen(true);
                  }}
                  isEnrolling={applying && selectedProgram?.id === program.id}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Application Confirmation Dialog */}
      <Dialog open={applyDialogOpen} onOpenChange={setApplyDialogOpen}>
        <DialogContent className="w-full max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GraduationCap className="size-5" />
              Apply for Program
            </DialogTitle>
            <DialogDescription>
              You are applying for the following program. Your application will be reviewed by staff.
            </DialogDescription>
          </DialogHeader>
          {selectedProgram && (
            <div className="rounded-lg border bg-muted/50 p-4 space-y-2 text-sm">
              <p className="font-semibold text-base">{selectedProgram.name}</p>
              {selectedProgram.description && (
                <p className="text-muted-foreground">{selectedProgram.description}</p>
              )}
              <div className="flex items-center gap-2 text-muted-foreground pt-1">
                <Calendar className="size-3.5" />
                <span>{formatDate(selectedProgram.start_date)} – {formatDate(selectedProgram.end_date)}</span>
              </div>
              {selectedProgram.instructor && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <User className="size-3.5" />
                  <span>Instructor: {selectedProgram.instructor}</span>
                </div>
              )}
            </div>
          )}
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
            <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
            <span>Your application will be reviewed by staff before enrollment is confirmed.</span>
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button onClick={handleApply} disabled={applying} className="w-full">
              {applying ? 'Submitting...' : 'Submit Application'}
            </Button>
            <Button variant="outline" onClick={() => setApplyDialogOpen(false)} disabled={applying} className="w-full">
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
