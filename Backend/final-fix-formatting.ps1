# Final TypeScript Code Formatting Fixer
# One more comprehensive pass to catch remaining patterns

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false
)

Write-Host "====== Final TypeScript Code Formatting Fixer ======`n" -ForegroundColor Green

if (-not (Test-Path $ApiPath)) {
    Write-Host "ERROR: API path not found: $ApiPath" -ForegroundColor Red
    exit 1
}

$files = Get-ChildItem -Path $ApiPath -Filter "*.ts" -Recurse | 
    Where-Object { $_.FullName -notmatch "node_modules" }

Write-Host "Found $($files.Count) TypeScript file(s)`n"

$filesFixed = 0

foreach ($file in $files) {
    $relativePath = $file.FullName.Substring($ApiPath.Length).TrimStart('\')
    
    $content = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    $originalContent = $content
    $hasChanges = $false
    
    # CRITICAL: Fix "// commentexport" - comment directly followed by export
    if ($content -match '//[^\n]*\nexport') {
        # Ensure double newline after comments before exports
        $content = $content -replace '(//[^\n]*)\nexport', "`$1`n`nexport"
        $hasChanges = $true
    }
    
    # Fix "} // commentexport" patterns - properly escaping slashes
    if ($content -match '\}[ ]*//' -and $content -match 'export\s+') {
        $content = $content -replace '(\})[ ]*(//[^\n]*)\nexport', "`$1`n`n`$2`nexport"
        $hasChanges = $true
    }
    
    # Fix "};export" - no space/newline between schema and export
    if ($content -match '};export') {
        $content = $content -replace '(};)\s*(?=export)', "`$1`n`n"
        $hasChanges = $true
    }
    
    # Fix "  }  const" or "  }  if" etc - braces followed by statements on same line
    if ($content -match '\}[ ]{2,}(const|if|return|try|for)') {
        $content = $content -replace '(\})[ ]{2,}(const|if|return|try|for)', "`$1`n  `$2"
        $hasChanges = $true
    }
    
    # Fix lines with excessive internal spacing that indicate compression
    $lines = $content.Split("`n")
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        # If line has "if (...) { return ... } const" pattern
        if ($line -match 'if\s*\([^)]*\)\s*\{[^}]*\}\s*(const|export)') {
            # Split this line
            $lines[$i] = $line -replace '(\})\s*(const|export)', "`$1`n  `$2"
            $hasChanges = $true
        }
    }
    
    if ($hasChanges) {
        $content = $lines -join "`n"
    }
    
    if ($hasChanges -and $content -ne $originalContent) {
        Write-Host "Processing: $relativePath" -ForegroundColor Cyan
        Write-Host "  [FIXED] Applied final formatting pass" -ForegroundColor Green
        
        if (-not $Preview) {
            $backupPath = "$($file.FullName).final.backup"
            if (-not (Test-Path $backupPath)) {
                Copy-Item -Path $file.FullName -Destination $backupPath -Force
                Write-Host "  Backed up to: $(Split-Path -Leaf $backupPath)" -ForegroundColor Gray
            }
            
            [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
            Write-Host "  Saved corrected file" -ForegroundColor Green
            $filesFixed++
        } else {
            Write-Host "  [DRY RUN] Would apply final fixes" -ForegroundColor Yellow
            $filesFixed++
        }
    }
}

Write-Host "`n====== Summary ======`n"
Write-Host "Files processed:        $filesFixed"

if ($Preview) {
    Write-Host "[DRY RUN MODE] No files were actually modified" -ForegroundColor Yellow
} else {
    if ($filesFixed -gt 0) {
        Write-Host "Final formatting fixes applied successfully" -ForegroundColor Green
    } else {
        Write-Host "All files are properly formatted" -ForegroundColor Yellow
    }
}

Write-Host ""
