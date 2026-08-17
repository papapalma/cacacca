$files = @(
  'Backend\src\app\api\admin\audit-logs\route.ts',
  'Backend\src\app\api\admin\backup\route.ts',
  'Backend\src\app\api\admin\data-breach\route.ts',
  'Backend\src\app\api\admin\feature-flags\[id]\route.ts',
  'Backend\src\app\api\admin\feature-flags\route.ts',
  'Backend\src\app\api\admin\file-cleanup\route.ts',
  'Backend\src\app\api\admin\file-migration\route.ts',
  'Backend\src\app\api\admin\reports\cross-tenant-comparison\route.ts',
  'Backend\src\app\api\admin\reports\platform-summary\route.ts',
  'Backend\src\app\api\attendance\route.ts',
  'Backend\src\app\api\attendance\schedules\[id]\overrides\[overrideId]\route.ts',
  'Backend\src\app\api\attendance\schedules\[id]\overrides\route.ts',
  'Backend\src\app\api\attendance\schedules\[id]\route.ts',
  'Backend\src\app\api\attendance\schedules\route.ts',
  'Backend\src\app\api\certificates\[id]\route.ts',
  'Backend\src\app\api\certificates\route.ts',
  'Backend\src\app\api\certificates\templates\[id]\route.ts',
  'Backend\src\app\api\certificates\templates\route.ts',
  'Backend\src\app\api\enrollments\[id]\route.ts',
  'Backend\src\app\api\enrollments\route.ts',
  'Backend\src\app\api\files\[...path]\route.ts',
  'Backend\src\app\api\items\[id]\route.ts',
  'Backend\src\app\api\items\route.ts',
  'Backend\src\app\api\lendings\[id]\route.ts',
  'Backend\src\app\api\lendings\overdue\route.ts',
  'Backend\src\app\api\lendings\route.ts',
  'Backend\src\app\api\lendings\stats\route.ts',
  'Backend\src\app\api\notifications\route.ts',
  'Backend\src\app\api\programs\[id]\notify-trainees\route.ts',
  'Backend\src\app\api\programs\[id]\route.ts',
  'Backend\src\app\api\programs\route.ts',
  'Backend\src\app\api\registrations\[id]\route.ts',
  'Backend\src\app\api\registrations\pending-count\route.ts',
  'Backend\src\app\api\registrations\route.ts',
  'Backend\src\app\api\reports\inventory\route.ts',
  'Backend\src\app\api\reports\inventory-summary\route.ts',
  'Backend\src\app\api\reports\programs\route.ts',
  'Backend\src\app\api\reports\trainee-demographics\route.ts',
  'Backend\src\app\api\reports\trainees\route.ts',
  'Backend\src\app\api\reports\training-summary\route.ts',
  'Backend\src\app\api\sessions\route.ts',
  'Backend\src\app\api\tenants\[id]\export\route.ts',
  'Backend\src\app\api\trainees\[id]\anonymize\route.ts',
  'Backend\src\app\api\trainees\[id]\confirm-email-change\route.ts',
  'Backend\src\app\api\trainees\[id]\notification-preferences\route.ts',
  'Backend\src\app\api\trainees\[id]\personal-data\route.ts',
  'Backend\src\app\api\trainees\[id]\request-email-change\route.ts',
  'Backend\src\app\api\trainees\[id]\restore\route.ts',
  'Backend\src\app\api\trainees\[id]\route.ts',
  'Backend\src\app\api\trainees\route.ts',
  'Backend\src\app\api\upload\tenant\route.ts'
)

$fixedCount = 0
$totalReplacements = 0

foreach ($file in $files) {
  if (Test-Path $file) {
    $content = Get-Content $file -Encoding UTF8
    $original = $content

    # Add NextResponse to imports if it's being used in casts but not imported
    if ($content -match 'as NextResponse' -and $content -notmatch 'import.*NextResponse.*from.*next/server') {
      # Find the import line for NextRequest and add NextResponse there
      $content = $content -replace "(import.*NextRequest.*from 'next/server')", '$1'.Replace("NextRequest", "{ NextRequest, NextResponse }")
      $content = $content -replace "(import { NextRequest", "import { NextRequest, NextResponse"
      $fixedCount++
    }

    # Replace the error casting pattern
    $content = $content -replace 'if \(ctxResult\.error\) return ctxResult\.error;', 'if (ctxResult.error) return ctxResult.error as NextResponse;'

    if ($original -ne $content) {
      Set-Content $file -Value $content -Encoding UTF8 -NoNewline
      Write-Host "Fixed: $file"
    }
  }
}

Write-Host "`nTotal files fixed: $fixedCount"
