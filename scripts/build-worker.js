import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=new URL('../',import.meta.url);
const client=new URL('dist/',root);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const modules=(await readdir(new URL('modules/',client))).filter(name=>name.endsWith('.js')).sort();
const paths=['index.html','style.css','app.js',...modules.map(name=>'modules/'+name)];
const assets=Object.fromEntries(await Promise.all(paths.map(async path=>[
  path==='index.html'?'/':'/'+path,
  {type:types[extname(path)],body:await readFile(new URL(path,client),'utf8')},
])));
const validation=await readFile(new URL('modules/workspace-schema.js',client),'utf8');
const googleJobs=await readFile(new URL('worker/google-jobs.js',root),'utf8');
const jobSources=await readFile(new URL('worker/job-sources.js',root),'utf8');
const worker=await readFile(new URL('worker/index.js',root),'utf8');
const output=new URL('server/index.js',client);
await mkdir(dirname(fileURLToPath(output)),{recursive:true});
await writeFile(output,[
  'const assets = '+JSON.stringify(assets)+';',
  validation.replace('export function','function'),
  googleJobs,
  jobSources,
  worker.replace(/^import .*;\n/gm,''),
].join('\n'));
