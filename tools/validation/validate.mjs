import {readdirSync, readFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateBytes} from 'gltf-validator';

const defaults = fileURLToPath(new URL('../../assets', import.meta.url));
const roots = process.argv.length > 2 ? process.argv.slice(2) : [defaults];
let checked = 0;
const issues = {errors: 0, warnings: 0};
for (const root of roots) {
  const files = readdirSync(root, {recursive: true}).filter(name => name.endsWith('.glb'));
  if (!files.length) throw new Error('Found no GLBs in ' + root);
  for (const file of files.sort()) {
    const bytes = readFileSync(join(resolve(root), file));
    const report = await validateBytes(bytes, {uri: file, maxIssues: 32});
    const {numErrors, numWarnings, messages} = report.issues;
    if (numErrors || numWarnings) console.log(file, numErrors, numWarnings, messages.filter(m=>m.severity<=1).slice(0,2));
    checked++;
    issues.errors += numErrors;
    issues.warnings += numWarnings;
  }
}
console.log({checked, ...issues});
if (issues.errors || issues.warnings) process.exitCode = 1;
