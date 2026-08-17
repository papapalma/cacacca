const fs = require('fs');
const path = require('path');

function fixCompressedComments(filePath) {
    let content = fs.readFileSync(filePath, 'utf-8');
    const original = content;
    let fixCount = 0;
    
    const lines = content.split('\n');
    const newLines = [];
    
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        
        // FIX 1: Line with "export - " or "export ΓÇö " (comment not properly separated)
        // Pattern: "export - comment text" or "export ΓÇö comment text"
        // Should be: "// - comment text" on one line, "export" on next
        if (line.match(/^\s*export\s*[-–ΓÇö]/)) {
            // Extract the comment part
            const match = line.match(/^\s*export\s*([-–ΓÇö].*?)$/);
            if (match) {
                newLines.push(`// ${match[1]}`);
                newLines.push('');
                newLines.push('export');
                fixCount++;
                continue;
            }
        }
        
        // FIX 2: Comment text merged into export keyword
        // Pattern: "// TEXT export const" (missing newline after comment)
        // This happens when a comment and export are on same line
        if (line.match(/\/\/[^/].*?\sexport\s+/) && !line.match(/^\/\//)) {
            const match = line.match(/(\/\/[^\n]*?)(\s*export\s+.*)$/);
            if (match) {
                newLines.push(match[1]);
                newLines.push('');
                newLines.push(match[2].trim());
                fixCount++;
                continue;
            }
        }
        
        // FIX 3: Malformed em-dash characters ΓÇö (should be --)
        if (line.includes('ΓÇö')) {
            line = line.replace(/ΓÇö/g, '--');
            fixCount++;
        }
        
        // FIX 4: Handle "// OPTIONS /api/... " with export instead of newline
        // Pattern where we have comment continuation that should be on separate line
        if (line.match(/\/\/\s*(?:GET|POST|PUT|DELETE|PATCH|OPTIONS)\s+\/api\/.*?(?:export|async\s+function)/) &&
            !line.match(/^\s*\/\//)) {
            // Split at export or async
            const match = line.match(/(\/\/[^\n]*?)(export|async\s+function.*)$/);
            if (match) {
                newLines.push(match[1]);
                newLines.push('');
                newLines.push(match[2].trim());
                fixCount++;
                continue;
            }
        }
        
        newLines.push(line);
    }
    
    content = newLines.join('\n');
    
    // Cleanup excessive blanks
    content = content.replace(/\n\n\n+/g, '\n\n');
    
    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf-8');
        return fixCount;
    }
    return 0;
}

function walkDir(dir) {
    const files = fs.readdirSync(dir);
    let filesFixed = 0;
    let totalFixes = 0;
    
    for (const file of files) {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        
        if (stat.isDirectory()) {
            if (!filePath.includes('node_modules')) {
                const [fixed, fixes] = walkDir(filePath);
                filesFixed += fixed;
                totalFixes += fixes;
            }
        } else if (file === 'route.ts' || (file.endsWith('.ts') && !file.includes('backup'))) {
            const fixes = fixCompressedComments(filePath);
            if (fixes > 0) {
                console.log(`✓ Fixed: ${filePath.replace(process.cwd() + path.sep, '')} (${fixes} issues)`);
                filesFixed++;
                totalFixes += fixes;
            }
        }
    }
    
    return [filesFixed, totalFixes];
}

const apiPath = path.join(__dirname, 'src', 'app', 'api');
console.log('Fixing compressed comment patterns...\n');

const [filesFixed, totalFixes] = walkDir(apiPath);

console.log(`\n✓ Fixed ${filesFixed} files (${totalFixes} patterns corrected)`);
