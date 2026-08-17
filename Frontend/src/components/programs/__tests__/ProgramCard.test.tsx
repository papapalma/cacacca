import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProgramCard } from '../ProgramCard';

// Mock the useMediaQuery hook
vi.mock('../../../hooks/useMediaQuery', () => ({
  useMediaQuery: vi.fn((query: string) => query === '(min-width: 1024px)'),
  breakpoints: {
    desktop: '(min-width: 1024px)',
  },
}));

import { useMediaQuery } from '../../../hooks/useMediaQuery';

describe('ProgramCard - Button Visibility Behavior', () => {
  const mockProgram = {
    id: '1',
    name: 'React Basics',
    description: 'Learn React fundamentals',
    start_date: '2024-01-01',
    end_date: '2024-02-01',
    status: 'active',
    instructor: 'John Doe',
    duration_weeks: 4,
    max_trainees: 30,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Desktop Button Visibility (Hover-based)', () => {
    beforeEach(() => {
      vi.mocked(useMediaQuery).mockReturnValue(true); // Desktop
    });

    it('should hide button on desktop by default', () => {
      render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const button = screen.getByRole('button', { name: /enroll/i });
      expect(button.className).toContain('opacity-0');
    });

    it('should show button on desktop hover', async () => {
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const card = container.querySelector('[tabindex="0"]');
      expect(card).toBeInTheDocument();

      fireEvent.mouseEnter(card!);

      await waitFor(() => {
        const button = screen.getByRole('button', { name: /enroll/i });
        expect(button.className).toContain('opacity-100');
      });
    });

    it('should hide button on mouse leave', async () => {
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const card = container.querySelector('[tabindex="0"]');

      // First show the button
      fireEvent.mouseEnter(card!);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /enroll/i }).className).toContain('opacity-100');
      });

      // Then hide it
      fireEvent.mouseLeave(card!);

      await waitFor(() => {
        const button = screen.getByRole('button', { name: /enroll/i });
        expect(button.className).toContain('opacity-0');
      });
    });
  });

  describe('Mobile Button Visibility (Touch-based)', () => {
    beforeEach(() => {
      vi.mocked(useMediaQuery).mockReturnValue(false); // Mobile
    });

    it('should hide button on mobile by default', () => {
      render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const button = screen.getByRole('button', { name: /enroll/i });
      expect(button.className).toContain('opacity-0');
    });

    it('should show button on mobile touch start', async () => {
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const card = container.querySelector('[tabindex="0"]');

      fireEvent.touchStart(card!);

      await waitFor(() => {
        const button = screen.getByRole('button', { name: /enroll/i });
        expect(button.className).toContain('opacity-100');
      });
    });

    it('should hide button on touch end', async () => {
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const card = container.querySelector('[tabindex="0"]');

      // Show button with touch
      fireEvent.touchStart(card!);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /enroll/i }).className).toContain('opacity-100');
      });

      // Hide button
      fireEvent.touchEnd(card!);

      await waitFor(() => {
        const button = screen.getByRole('button', { name: /enroll/i });
        expect(button.className).toContain('opacity-0');
      });
    });

    it('should show button on focus', async () => {
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const card = container.querySelector('[tabindex="0"]');

      fireEvent.focus(card!);

      await waitFor(() => {
        const button = screen.getByRole('button', { name: /enroll/i });
        expect(button.className).toContain('opacity-100');
      });
    });

    it('should hide button on blur', async () => {
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const card = container.querySelector('[tabindex="0"]');

      fireEvent.focus(card!);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /enroll/i }).className).toContain('opacity-100');
      });

      fireEvent.blur(card!);

      await waitFor(() => {
        const button = screen.getByRole('button', { name: /enroll/i });
        expect(button.className).toContain('opacity-0');
      });
    });
  });

  describe('Button State Management', () => {
    it('should display "Enroll" button when not enrolled', () => {
      render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const button = screen.getByRole('button', { name: /enroll/i });
      expect(button).toBeInTheDocument();
      expect(button).not.toBeDisabled();
    });

    it('should display "Enrolled" button when enrolled', () => {
      render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={true}
          enrollmentStatus="in-progress"
          onEnroll={vi.fn()}
        />
      );

      const button = screen.getByRole('button', { name: /enrolled/i });
      expect(button).toBeInTheDocument();
      expect(button).toBeDisabled();
    });

    it('should display "Graduate" button when program completed', () => {
      render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={true}
          enrollmentStatus="completed"
          graduatedDate={new Date('2024-02-01')}
          onEnroll={vi.fn()}
        />
      );

      const button = screen.getByRole('button', { name: /graduate/i });
      expect(button).toBeInTheDocument();
      expect(button).toBeDisabled();
    });

    it('should call onEnroll when button clicked', async () => {
      const onEnroll = vi.fn();
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={onEnroll}
        />
      );

      const card = container.querySelector('[tabindex="0"]');
      fireEvent.mouseEnter(card!); // Show button on desktop

      await waitFor(() => {
        const button = screen.getByRole('button', { name: /enroll/i });
        fireEvent.click(button);
      });

      expect(onEnroll).toHaveBeenCalled();
    });
  });

  describe('Accessibility', () => {
    it('should have tabIndex for keyboard navigation', () => {
      const { container } = render(
        <ProgramCard
          program={mockProgram}
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const card = container.querySelector('[tabindex="0"]');
      expect(card).toBeInTheDocument();
    });

    it('should have alt text for program image', () => {
      render(
        <ProgramCard
          program={mockProgram}
          photoUrl="http://example.com/image.jpg"
          isEnrolled={false}
          enrollmentStatus="accepting"
          onEnroll={vi.fn()}
        />
      );

      const image = screen.getByAltText('React Basics');
      expect(image).toBeInTheDocument();
    });
  });
});
