const fs = require('fs');
const path = require('path');

function decompressFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf-8');
    const original = content;
    let fixCount = 0;
    
    // CRITICAL FIX 1: Remove /** at start (corrupted doc comment)
    if (content.startsWith('/** * ')) {
        content = content.replace(/^\*\*\/\s*\* /, '/**\n * ');
        fixCount++;
    }
    
    // CRITICAL FIX 2: import { NextRequest... should be on new line after comment
    content = content.replace(/^(\*\s+Updated.*?\*\/)(import\s+\{)/m, '$1\n\n$2');
    if (content !== original) fixCount++;
    
    // FIX 3: Split comment directly followed by export on same line
    // Pattern: "// COMMENT_TEXTexport KEYWORD"
    const lines = content.split('\n');
    const newLines = [];
    
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        
        // Check if this line has a comment followed directly by export (no space/newline)
        if (line.match(/\/\/\s*[A-Z][^]*?export\s+/)) {
            // Split at the export keyword
            const match = line.match(/(\/\/[^\n]*?)(export\s+.*)$/);
            if (match) {
                newLines.push(match[1].trimRight());
                newLines.push('');
                newLines.push(match[2]);
                fixCount++;
                continue;
            }
        }
        
        // Check if line has multiple statements compressed with return
        // Pattern: "return ...;} // COMMENT export"
        if (line.match(/return\s+[^;]*;\}\s*\/\/[^\n]*export/)) {
            const match = line.match(/(return\s+[^;]*;\})\s*(\/\/[^\n]*)(export.*)$/);
            if (match) {
                newLines.push(match[1]);
                newLines.push('');
                newLines.push(match[2]);
                newLines.push('');
                newLines.push(match[3]);
                fixCount++;
                continue;
            }
        }
        
        // Check for closing brace semicolon followed by comment and export
        // Pattern: "}; // COMMENT export const"
        if (line.match(/\};\s*\/\/[^\n]*export\s+const/)) {
            const match = line.match(/(\};)\s*(\/\/[^\n]*)(export\s+const.*)$/);
            if (match) {
                newLines.push(match[1]);
                newLines.push('');
                newLines.push(match[2]);
                newLines.push('');
                newLines.push(match[3]);
                fixCount++;
                continue;
            }
        }
        
        // Check for closing brace without semicolon followed by comment and export
        // Pattern: "} // COMMENT export function"
        if (line.match(/\}\s*\/\/[^\n]*export\s+(?:async\s+)?function/)) {
            const match = line.match(/(\})\s*(\/\/[^\n]*)(export.*)$/);
            if (match) {
                newLines.push(match[1]);
                newLines.push('');
                newLines.push(match[2]);
                newLines.push('');
                newLines.push(match[3]);
                fixCount++;
                continue;
            }
        }
        
        newLines.push(line);
    }
    
    content = newLines.join('\n');
    
    // Clean up excessive blank lines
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
            const fixes = decompressFile(filePath);
            if (fixes > 0) {
                console.log(`✓ Fixed: ${filePath.replace(process.cwd() + path.sep, '')}`);
                filesFixed++;
                totalFixes += fixes;
            }
        }
    }
    
    return [filesFixed, totalFixes];
}

const apiPath = path.join(__dirname, 'src', 'app', 'api');
console.log('Decompressing TypeScript route files...\n');

const [filesFixed, totalFixes] = walkDir(apiPath);

console.log(`\n✓ Decompressed ${filesFixed} files (${totalFixes} patterns fixed)`);
