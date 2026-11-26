import { isWorkspace } from '../dist/modules/workspace-schema.js';
import { assets } from './assets.js';

const maxBytes = 1_000_000;
const readWorkspace = 'SELECT revision, data FROM workspaces WHERE owner_id = ?';
const insertWorkspace = 'INSERT OR IGNORE INTO workspaces(owner_id,revision,data) VALUES(?,1,?)';
const updateWorkspace = `UPDATE workspaces SET data = ?, revision = revision + 1,
  updated_at = CURRENT_TIMESTAMP WHERE owner_id = ? AND revision = ?`;

function json(data,status=200){
  return Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
}

async function readBody(request,limit=maxBytes){
  if(!request.body || Number(request.headers.get('Content-Length'))>limit)return null;
  const reader=request.body.getReader();
  const decoder=new TextDecoder();
  let size=0;
  let text='';
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>limit){
      await reader.cancel();
      return null;
    }
    text+=decoder.decode(value,{stream:true});
  }
  try{return JSON.parse(text+decoder.decode());}catch{return null;}
}

async function workspaceApi(request, database, origin){
  const owner=request.headers.get('oai-authenticated-user-id');
  if(!owner)return json({error:'Sign in to NextRole to access your cloud workspace.'},401);
  if(!database)return json({error:'Cloud workspace storage is unavailable.'},503);

  try{
    if(request.method==='GET'){
      const row=await database.prepare(readWorkspace).bind(owner).first();
      return json(row?{revision:row.revision,workspace:JSON.parse(row.data)}:{revision:0,workspace:null});
    }
    if(request.method!=='PUT')return json({error:'Method unavailable.'},405);
    if(request.headers.get('Origin')!==origin || request.headers.get('Content-Type')!=='application/json'){
      return json({error:'Open NextRole directly to save your workspace.'},403);
    }
    const {workspace,revision}=await readBody(request)??{};
    if(!Number.isSafeInteger(revision)||revision<0||!isWorkspace(workspace)){
      return json({error:'The backup is invalid or exceeds 1 MB.'},400);
    }
    const data=JSON.stringify(workspace);
    const statement=revision===0
      ?database.prepare(insertWorkspace).bind(owner,data)
      :database.prepare(updateWorkspace).bind(data,owner,revision);
    const result=await statement.run();
    if(result.meta.changes!==1)return json({error:'Another device saved a newer workspace. Reopen Settings and review before saving again.'},409);
    return json({revision:revision+1});
  }catch{
    return json({error:'Cloud workspace storage is unavailable.'},503);
  }
}

export default {
  fetch(request,env){
    const {pathname,origin}=new URL(request.url);
    if(pathname==='/api/job-sources')return jobSourcesApi(request,env,origin);
    if(pathname==='/api/google-jobs')return googleJobsApi(request,env,origin);
    if(pathname==='/api/workspace')return workspaceApi(request,env.DB,origin);
    if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405});
    const asset=Object.hasOwn(assets,pathname)?assets[pathname]:null;
    if(!asset)return new Response('Page unavailable',{status:404});
    return new Response(request.method==='HEAD'?null:asset.body,{headers:{
      'Content-Type':asset.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff',
    }});
  },
};
