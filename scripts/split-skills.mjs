// One-time migration: src/content/skills.json -> src/content/skills/<id>.json
import { promises as fs } from 'node:fs';
import path from 'node:path';

const source = path.join('src', 'content', 'skills.json');
const targetDir = path.join('src', 'content', 'skills');

const list = JSON.parse(await fs.readFile(source, 'utf8'));
await fs.mkdir(targetDir, { recursive: true });
for (const { id, ...data } of list) {
  await fs.writeFile(path.join(targetDir, `${id}.json`), JSON.stringify(data, null, 2) + '\n');
  console.log('created', `${id}.json`);
}
await fs.rename(source, `${source}.bak`);
console.log('Done. The old file was kept as skills.json.bak');