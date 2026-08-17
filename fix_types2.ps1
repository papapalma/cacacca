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
    $content = Get-Content $file -Raw
    # Replace all occurrences globally
    $newContent = $content -replace 'if \(ctxResult\.error\) return ctxResult\.error;', 'if (ctxResult.error) return ctxResult.error as NextResponse;'
    $replacements = ([regex]::Matches($content, 'if \(ctxResult\.error\) return ctxResult\.error;')).Count
    
    if ($content -ne $newContent) {
      Set-Content $file -Value $newContent -NoNewline
      if ($replacements -gt 0) {
        $fixedCount++
        $totalReplacements += $replacements
        Write-Host "Fixed: $file ($replacements replacements)"
      }
    }
  }
}

Write-Host "`nTotal files fixed: $fixedCount"
Write-Host "Total replacements: $totalReplacements"
