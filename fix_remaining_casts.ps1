$files = Get-ChildItem -Path "Backend\src\app\api" -Include "*.ts" -Recurse | 
  Where-Object { (Get-Content $_.FullName) -match 'if \(ctxResult\.error\) return ctxResult\.error;' } | 
  Select-Object -ExpandProperty FullName

Write-Host "Found $($files.Count) files to fix"

$fixedCount = 0
foreach ($file in $files) {
  if ($null -ne $file) {
    # Read the file with proper encoding, preserving line breaks
    $content = [System.IO.File]::ReadAllText($file)
    $original = $content
    
    # Replace only the specific pattern, preserving all structure
    $content = $content.Replace(
      'if (ctxResult.error) return ctxResult.error;',
      'if (ctxResult.error) return ctxResult.error as NextResponse;'
    )
    
    if ($original -ne $content) {
      # Write back with proper encoding
      [System.IO.File]::WriteAllText($file, $content, [System.Text.Encoding]::UTF8)
      Write-Host "Fixed: $file"
      $fixedCount++
    }
  }
}

Write-Host "`nTotal files fixed: $fixedCount"
