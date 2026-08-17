#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

// Configuration
const API_DIR = path.join(__dirname, '../src/app/api');
const MIN_LENGTH_FOR_MINIFIED = 500;
const MAX_LINES_FOR_MINIFIED = 5;

/**
 * Recursively find all route.ts files
 */
function findRouteFiles(dir, files = []) {
  const items = fs.readdirSync(dir);

  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      // Skip node_modules and other common exclusions
      if (item === 'node_modules' || item.startsWith('.')) {
        continue;
      }
      findRouteFiles(fullPath, files);
    } else if (item === 'route.ts') {
      files.push(fullPath);
    }
  }

  return files;
}

/**
 * Check if file appears to be minified
 */
function isMinified(content) {
  const length = content.length;
  const lines = content.split('\n').length;

  return length > MIN_LENGTH_FOR_MINIFIED && lines < MAX_LINES_FOR_MINIFIED;
}

/**
 * Format TypeScript content by adding proper newlines and indentation
 */
function formatContent(content) {
  let formatted = content;

  // Step 1: Split statements on semicolons (except in strings/comments)
  // Replace "; keyword" with ";\nkeyword" for major keywords
  formatted = formatted.replace(/;\s*(import|export|const|let|var|function|async|if|for|while|return|case|default)\s+/g, ';\n\n$1 ');

  // Step 2: Split closing brace from next statement
  formatted = formatted.replace(/}\s*(import|export|const|let|function|async|if|for|while|case|\/\/|\/\*)/g, '}\n\n$1');

  // Step 3: Split braces onto new lines
  formatted = formatted.replace(/\{\s*/g, ' {\n');
  formatted = formatted.replace(/\s*\}/g, '\n}');

  // Step 4: Split lines and apply indentation
  let lines = formatted.split('\n');

  const result = [];
  let indentLevel = 0;

  for (let line of lines) {
    const trimmed = line.trim();

    // Skip empty lines but preserve structure
    if (!trimmed) {
      if (result.length > 0 && result[result.length - 1] !== '') {
        result.push('');
      }
      continue;
    }

    // Adjust indent for closing brackets BEFORE outputting
    if (trimmed.startsWith('}') || trimmed.startsWith(']')) {
      indentLevel = Math.max(0, indentLevel - 1);
    }

    // Count brackets to adjust future indentation
    const openCount = (trimmed.match(/{/g) || []).length;
    const closeCount = (trimmed.match(/}/g) || []).length;

    // Apply indentation
    const indent = ' '.repeat(indentLevel * 2);
    result.push(indent + trimmed);

    // Adjust for next line
    indentLevel += openCount - closeCount;
    indentLevel = Math.max(0, indentLevel);
  }

  // Step 5: Remove consecutive blank lines
  const final = [];
  let lastWasBlank = false;
  for (const line of result) {
    if (!line.trim()) {
      if (!lastWasBlank) {
        final.push('');
        lastWasBlank = true;
      }
    } else {
      final.push(line);
      lastWasBlank = false;
    }
  }

  let content_ = final.join('\n');
  if (content_ && !content_.endsWith('\n')) {
    content_ += '\n';
  }

  return content_;
}

/**
 * Main execution
 */
function main() {
  console.log('🔍 Searching for route.ts files...\n');

  const routeFiles = findRouteFiles(API_DIR);
  console.log(`Found ${routeFiles.length} route.ts file(s)\n`);

  if (routeFiles.length === 0) {
    console.log('✨ No route files found.');
    return;
  }

  const fixedFiles = [];
  const skippedFiles = [];

  for (const filePath of routeFiles) {
    const relativePath = path.relative(process.cwd(), filePath);
    const content = fs.readFileSync(filePath, 'utf-8');

    if (isMinified(content)) {
      console.log(`✏️  Formatting: ${relativePath}`);
      const formatted = formatContent(content);
      fs.writeFileSync(filePath, formatted, 'utf-8');
      fixedFiles.push(relativePath);
    } else {
      console.log(`⏭️  Skipping (already formatted): ${relativePath}`);
      skippedFiles.push(relativePath);
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log('📊 Summary:');
  console.log('='.repeat(60));
  console.log(`✅ Fixed: ${fixedFiles.length} file(s)`);
  if (fixedFiles.length > 0) {
    fixedFiles.forEach(f => console.log(`   - ${f}`));
  }

  console.log(`⏭️  Skipped: ${skippedFiles.length} file(s)`);
  if (skippedFiles.length > 0 && skippedFiles.length <= 5) {
    skippedFiles.forEach(f => console.log(`   - ${f}`));
  }

  console.log('='.repeat(60));
}

main();
