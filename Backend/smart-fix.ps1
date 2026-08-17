# Smart TypeScript Code Formatting Fixer
# Restore from backups and apply targeted regex fixes

$ApiPath = "$PSScriptRoot\src\app\api"

Write-Host "====== Smart TypeScript Formatting Fixer ======`n" -ForegroundColor Green

# Restore all from backups first
$backups = Get-ChildItem -Path $ApiPath -Filter "*.nuclear.backup" -Recurse
Write-Host "Restoring $($backups.Count) files from backups..."

foreach ($backup in $backups) {
    $original = $backup.FullName -replace '\.nuclear\.backup$', ''
    Copy-Item -Path $backup.FullName -Destination $original -Force
}

Write-Host "✓ Restored all files`n"

# Process files with fixes
$files = @(Get-ChildItem -Path $ApiPath -Filter "*.ts" -Recurse | Where-Object { $_.FullName -notmatch "node_modules" })

Write-Host "Processing $($files.Count) files..."
$filesFixed = 0

foreach ($file in $files) {
    $content = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    $before = $content
    
    # Fix 1: Comment directly followed by export
    $content = $content -replace '(//[^\n]*?)(export\s+(?:async\s+)?(?:function|const))', "`$1`n`nexport `$2"
    
    # Fix 2: Closing braces with export on same line
    $content = $content -replace '(\}\);?)\s*(//[^\n]+)(export)', "`$1`n`n`$2`n`nexport"
    
    # Fix 3: Return statement followed by export
    $content = $content -replace '(return\s+[^;]*;\})\s*(export)', "`$1`n`n`$2"
    
    # Fix 4: Multiple closing on one line before export
    $content = $content -replace '(\}\);\}\);?)\s*(export)', "`$1`n`n`$2"
    
    # Normalize spacing
    $content = $content -replace "`n`n`n+", "`n`n"
    
    if ($content -ne $before) {
        [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
        $filesFixed++
    }
}

Write-Host "`n✓ Fixed $filesFixed files`n"
