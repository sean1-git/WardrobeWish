import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'node_modules', 'three');
const target = path.join(root, 'public', 'vendor', 'three');
await mkdir(target, { recursive: true });
for (const name of ['three.module.js', 'three.core.js']) {
  await copyFile(path.join(source, 'build', name), path.join(target, name));
}
const controls = await readFile(path.join(source, 'examples/jsm/controls/OrbitControls.js'), 'utf8');
if (!controls.includes("from 'three'")) throw new Error('Three controls import changed; review the local module preparation.');
await writeFile(path.join(target, 'OrbitControls.js'), controls.replaceAll("from 'three'", "from './three.module.js'"));
await copyFile(path.join(source, 'LICENSE'), path.join(target, 'LICENSE'));
console.log('Prepared local 3D model modules.');
