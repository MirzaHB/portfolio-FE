// Copies the built-in projects (src/data/projects.ts) into blob storage, where
// the API reads them. Run it once, before the first deploy of an API that has
// the projects endpoints: that API starts with an empty list, and the site
// would show "No projects yet" until something is in there.
//
//   AZURE_STORAGE_CONNECTION_STRING="..." node scripts/seed-projects.mjs
//
// Needs Node 22.18+ and the az CLI. Projects that already exist are left alone, so
// it is safe to run again and never undoes edits made in the site's editor.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECTS } from '../src/data/projects.ts';

if (!process.env.AZURE_STORAGE_CONNECTION_STRING) {
  console.error('Set AZURE_STORAGE_CONNECTION_STRING first.');
  process.exit(1);
}

const publicDir = fileURLToPath(new URL('../public', import.meta.url));
const CONTENT_TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.avif': 'image/avif' };

// az picks the connection string up from the environment, which keeps it out of
// the process list.
const az = (...args) =>
  execFileSync('az', ['storage', ...args, '--only-show-errors', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
const exists = (container, name) =>
  JSON.parse(az('blob', 'exists', '-c', container, '-n', name)).exists;

// Same names and access levels the API uses: documents private, photos public.
az('container', 'create', '-n', 'projects', '--public-access', 'off');
az('container', 'create', '-n', 'projectphotos', '--public-access', 'blob');

const dir = mkdtempSync(join(tmpdir(), 'seed-projects-'));
try {
  for (const [sortOrder, project] of PROJECTS.entries()) {
    const doc = `${project.id}.json`;
    if (exists('projects', doc)) {
      console.log(`${project.id}: already there, skipped`);
      continue;
    }

    const photos = (project.photos ?? []).map(photo => {
      const ext = extname(photo.url);
      // The API expects 32 hex characters; hashing keeps the id stable.
      const id = createHash('md5').update(photo.id).digest('hex');
      const blobName = `${project.id}/${id}${ext}`;
      if (!exists('projectphotos', blobName)) {
        az('blob', 'upload', '-c', 'projectphotos', '-n', blobName, '-f', join(publicDir, photo.url),
          '--content-type', CONTENT_TYPES[ext],
          '--content-cache-control', 'public, max-age=31536000, immutable');
      }
      return { id, blobName, caption: photo.caption ?? null, width: photo.width, height: photo.height };
    });

    const now = new Date().toISOString();
    const file = join(dir, doc);
    writeFileSync(file, JSON.stringify({
      id: project.id,
      title: project.title,
      summary: project.summary,
      body: project.body ?? null,
      tech: project.tech,
      timeframe: project.timeframe ?? null,
      repoUrl: project.repoUrl ?? null,
      liveUrl: project.liveUrl ?? null,
      blogId: project.blogId ?? null,
      featured: !!project.featured,
      published: true,
      sortOrder,
      photos,
      createdDate: now,
      updatedDate: now,
    }, null, 2));
    az('blob', 'upload', '-c', 'projects', '-n', doc, '-f', file, '--content-type', 'application/json');
    console.log(`${project.id}: added`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
