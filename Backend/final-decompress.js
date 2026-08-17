const fs = require('fs');
const path = require('path');

function decompressFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf-8');
    const original = content;
    let fixCount = 0;
    
    const lines = content.split('\n');
    const newLines = [];
    
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        
        // Fix 1: Lines with multiple statements separated by just spaces
        // Pattern: "} catch (error: any) {  // comment  if (error..." 
        // Should split on { but keep the structure
        if (line.includes('} catch') && line.includes('{') && line.length > 100) {
            // Split the catch block into separate lines
            const match = line.match(/^(\s*}\s*catch\s*\([^)]*\)\s*\{)(.*?)$/);
            if (match) {
                newLines.push(match[1]);
                // The rest goes on next iteration, properly formatted
                const remainder = match[2];
                if (remainder.trim()) {
                    newLines.push(remainder);
                }
                fixCount++;
                continue;
            }
        }
        
        // Fix 2: Lines with multiple semicolons indicating multiple statements
        // Pattern: "statement1; statement2; statement3;"
        // Only split if it looks like actual code being compressed
        if (line.match(/;\s*const\s+/) && !line.match(/^\/\//) && line.length > 120) {
            // This line has multiple const declarations on one line
            // Pattern like: "x = y; const z = ..."
            const parts = line.split(/;\s*(?=const|let|var|if|return|throw)/);
            for (let p = 0; p < parts.length; p++) {
                let part = parts[p].trim();
                if (p < parts.length - 1 && !part.endsWith('}')) {
                    part += ';';
                }
                if (part) {
                    newLines.push(part);
                    fixCount++;
                }
            }
            continue;
        }
        
        // Fix 3: Highly compressed if statements 
        // Pattern: "if (condition) { statement1; statement2; } else { ..."
        if (line.match(/if\s*\([^)]*\)\s*\{[^}]*\}\s*else\s*\{/) && line.length > 150) {
            // Split the if-else across multiple lines
            const ifMatch = line.match(/^(\s*if\s*\([^)]*\)\s*\{)([^}]*)(\}\s*else\s*\{)(.*)$/);
            if (ifMatch) {
                newLines.push(ifMatch[1]);
                const ifBody = ifMatch[2].trim();
                if (ifBody) newLines.push('  ' + ifBody);
                newLines.push(ifMatch[3]);
                const elseBody = ifMatch[4].trim();
                if (elseBody) newLines.push('  ' + elseBody);
                fixCount++;
                continue;
            }
        }
        
        // Fix 4: Complex compressed object assignments
        // Pattern: "const obj = { key1: val1,  key2: val2,  };  return ..."
        if (line.match(/const\s+\w+\s*=\s*\{[^}]*\};\s*(?:return|if|await)/) && line.length > 120) {
            // Extract the object declaration and what comes after
            const match = line.match(/^(\s*const\s+\w+\s*=\s*\{[^}]*\};?)\s*(.*)$/);
            if (match) {
                newLines.push(match[1]);
                if (match[2].trim()) {
                    newLines.push('');
                    newLines.push(match[2]);
                }
                fixCount++;
                continue;
            }
        }
        
        newLines.push(line);
    }
    
    content = newLines.join('\n');
    
    // Cleanup excess blank lines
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
                console.log(`✓ Decompressed: ${filePath.replace(process.cwd() + path.sep, '')} (${fixes} fixes)`);
                filesFixed++;
                totalFixes += fixes;
            }
        }
    }
    
    return [filesFixed, totalFixes];
}

const apiPath = path.join(__dirname, 'src', 'app', 'api');
console.log('Final decompression pass...\n');

const [filesFixed, totalFixes] = walkDir(apiPath);

console.log(`\n✓ Decompressed ${filesFixed} files (${totalFixes} patterns fixed)`);
