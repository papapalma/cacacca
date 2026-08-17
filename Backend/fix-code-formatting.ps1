# PowerShell Script to Fix Code Formatting Issues in TypeScript Files
# Purpose: Detects patterns where functions are not properly separated
#          and adds proper newlines to improve code readability

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false,
    [switch]$Verbose = $false
)

# Color output helpers
function Write-Success {
    param([string]$Message)
    Write-Host $Message -ForegroundColor Green
}

function Write-InfoMsg {
    param([string]$Message)
    Write-Host $Message -ForegroundColor Cyan
}

function Write-WarningMsg {
    param([string]$Message)
    Write-Host $Message -ForegroundColor Yellow
}

function Write-ErrorMsg {
    param([string]$Message)
    Write-Host $Message -ForegroundColor Red
}

# Validation
function Test-ApiPath {
    if (-not (Test-Path $ApiPath)) {
        Write-ErrorMsg "API path not found: $ApiPath"
        exit 1
    }
}

# Find all TypeScript files in the API directory
function Get-TypeScriptFiles {
    param([string]$Path)
    Get-ChildItem -Path $Path -Filter "*.ts" -Recurse | 
        Where-Object { $_.FullName -notmatch "node_modules" }
}

# Create backup of a file
function Backup-File {
    param([string]$FilePath)
    
    $backupPath = "$FilePath.backup"
    
    if (Test-Path $backupPath) {
        $timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
        $backupPath = "$FilePath.backup.$timestamp"
    }
    
    Copy-Item -Path $FilePath -Destination $backupPath
    return $backupPath
}

# Detect formatting issues
function Get-FormattingIssues {
    param([string]$FileContent)
    
    $issues = @()
    
    # Pattern 1: OPTIONS function directly followed by another export without newline
    if ($FileContent -match 'function\s+OPTIONS\s*\([^)]*\)\s*\{[^}]*return[^}]*\}\s*(?://[^\n]*)?\s*(?=export)') {
        $issues += "OPTIONS function not properly separated from next export"
    }
    
    # Pattern 2: Closing brace followed by comment then export without proper spacing
    if ($FileContent -match '\}\s*//[^\n]*\nexport' -and $FileContent -notmatch '\}\s*\n\s*\n') {
        $issues += "Closing brace followed by comment and export without proper spacing"
    }
    
    # Pattern 3: Multiple exports without proper newline separation
    $exportMatches = [regex]::Matches($FileContent, 'export\s+(?:const|async\s+function)')
    if ($exportMatches.Count -gt 1) {
        for ($i = 0; $i -lt $exportMatches.Count - 1; $i++) {
            $pos1 = $exportMatches[$i].Index + $exportMatches[$i].Length
            $pos2 = $exportMatches[$i + 1].Index
            
            $between = $FileContent.Substring($pos1, $pos2 - $pos1)
            if ($between -notmatch '\n\s*\n') {
                $issues += "Exports not properly separated by blank lines"
                break
            }
        }
    }
    
    return $issues
}

# Apply formatting fixes
function Fix-FormattingIssues {
    param([string]$FileContent)
    
    $originalContent = $FileContent
    
    # Fix 1: Ensure OPTIONS function has proper spacing from next export
    $FileContent = $FileContent -replace '(function\s+OPTIONS\s*\([^)]*\)\s*\{[^}]*\})\s*(?=export)', "`$1`n"
    
    # Fix 2: Add newline between closing brace and comment before export
    $FileContent = $FileContent -replace '(\})\s*(//[^\n]*)\n(?=export)', "`$1`n`n`$2`n"
    
    # Fix 3: Ensure double newline between exports
    $FileContent = $FileContent -replace '(export\s+(?:const|async\s+function)[^;{]*[;}])\s*\n(?!\n)(?=export)', "`$1`n`n"
    
    # Fix 4: Remove excess spacing (more than 3 consecutive newlines)
    $FileContent = $FileContent -replace '\n{4,}', "`n`n`n"
    
    return @{
        Content = $FileContent
        Changed = $FileContent -ne $originalContent
    }
}

# Process a single file
function Process-File {
    param(
        [string]$FilePath,
        [bool]$DryRun = $false
    )
    
    $fileName = Split-Path -Leaf $FilePath
    $relativePath = $FilePath.Substring($ApiPath.Length).TrimStart('\')
    
    Write-InfoMsg "  Processing: $relativePath"
    
    # Read file content
    $fileContent = Get-Content -Path $FilePath -Raw -ErrorAction Stop
    
    # Check for issues
    $issues = Get-FormattingIssues -FileContent $fileContent
    
    if ($issues.Count -eq 0) {
        Write-Success "    ✓ No formatting issues found"
        return @{
            File = $relativePath
            IssuesFound = 0
            Fixed = $false
            Status = "OK"
        }
    }
    
    # Display issues found
    Write-WarningMsg "    ! Found $($issues.Count) issue(s):"
    foreach ($issue in $issues) {
        Write-Host "      - $issue" -ForegroundColor Yellow
    }
    
    # Apply fixes
    $fixResult = Fix-FormattingIssues -FileContent $fileContent
    
    if ($DryRun) {
        Write-InfoMsg "    [DRY RUN] Would apply fixes"
        return @{
            File = $relativePath
            IssuesFound = $issues.Count
            Fixed = $fixResult.Changed
            Status = "DRY_RUN"
        }
    }
    
    if ($fixResult.Changed) {
        # Backup original file
        $backupPath = Backup-File -FilePath $FilePath
        Write-InfoMsg "    Backed up to: $(Split-Path -Leaf $backupPath)"
        
        # Write corrected content
        Set-Content -Path $FilePath -Value $fixResult.Content -Encoding UTF8 -ErrorAction Stop
        Write-Success "    ✓ Applied fixes and saved"
        
        return @{
            File = $relativePath
            IssuesFound = $issues.Count
            Fixed = $true
            Backup = $backupPath
            Status = "FIXED"
        }
    } else {
        Write-Success "    ✓ No changes needed after fix attempt"
        return @{
            File = $relativePath
            IssuesFound = $issues.Count
            Fixed = $false
            Status = "NO_CHANGE"
        }
    }
}

# Main execution
function Main {
    Write-Host "`n"
    Write-Host ("=" * 70) -ForegroundColor Cyan
    Write-Host "TypeScript Code Formatting Fixer" -ForegroundColor Cyan
    Write-Host ("=" * 70) -ForegroundColor Cyan
    
    # Validate path
    Test-ApiPath
    
    # Get all TypeScript files
    $files = @(Get-TypeScriptFiles -Path $ApiPath)
    
    if ($files.Count -eq 0) {
        Write-WarningMsg "`nNo TypeScript files found in $ApiPath"
        exit 0
    }
    
    Write-InfoMsg "`nFound $($files.Count) TypeScript file(s) to scan`n"
    
    # Process each file
    $results = @()
    foreach ($file in $files) {
        $result = Process-File -FilePath $file.FullName -DryRun $Preview
        $results += $result
    }
    
    # Summary
    Write-Host "`n"
    Write-Host ("=" * 70) -ForegroundColor Cyan
    Write-Host "Summary" -ForegroundColor Cyan
    Write-Host ("=" * 70) -ForegroundColor Cyan
    
    $filesFixed = @($results | Where-Object { $_.Status -eq "FIXED" }).Count
    $filesOk = @($results | Where-Object { $_.Status -eq "OK" }).Count
    $filesDryRun = @($results | Where-Object { $_.Status -eq "DRY_RUN" }).Count
    $totalIssuesFound = ($results | Where-Object { $_.IssuesFound -gt 0 } | Measure-Object -Property IssuesFound -Sum).Sum
    
    Write-Host "`nTotal files scanned:      $($results.Count)"
    Write-Host "Files with issues:        $($filesFixed + $filesDryRun)"
    Write-Host "Files OK:                 $filesOk"
    Write-Host "Total issues found:       $totalIssuesFound"
    
    if ($Preview) {
        Write-WarningMsg "`n[DRY RUN MODE] No files were modified"
        Write-InfoMsg "Run without -Preview flag to apply fixes"
    } else {
        if ($filesFixed -gt 0) {
            Write-Success "`n✓ All files have been processed and backed up!"
        }
    }
    
    Write-Host "`n" + ("=" * 70) + "`n"
    
    # Detailed results if verbose
    if ($Verbose -and $results.Count -gt 0) {
        Write-Host "Detailed Results:" -ForegroundColor Cyan
        Write-Host ""
        $results | ForEach-Object {
            Write-Host "File: $($_.File)" -ForegroundColor White
            Write-Host "  Status: $($_.Status)"
            Write-Host "  Issues Found: $($_.IssuesFound)"
            if ($_.Backup) {
                Write-Host "  Backup: $(Split-Path -Leaf $_.Backup)"
            }
            Write-Host ""
        }
    }
}

# Run main function
Main
