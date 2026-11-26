const endpoint = '/api/workspace';
export const localDatabase = ['127.0.0.1', 'localhost'].includes(location.hostname);

async function request(options){
  const response = await fetch(endpoint, options);
  if(response.status === 409)throw new Error('This backup changed in another tab. Reload Settings and try again.');
  if(!response.ok)throw new Error('The local database could not complete the request.');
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
