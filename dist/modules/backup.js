const endpoint = '/api/workspace';
export const localDatabase = ['127.0.0.1', 'localhost'].includes(location.hostname);

async function request(options){
  const response = await fetch(endpoint, options);
  if(!response.ok){
    const result=await response.json().catch(()=>null);
    throw new Error(result?.error||'The database could not complete the request.');
  }
  return response.json();
}

export function readBackup(){
  return request({cache:'no-store'});
}

export function writeBackup(workspace, revision){
  return request({
    method:'PUT',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({workspace,revision}),
  });
}
