export async function searchGoogleJobs(title,location,cursor){
  const response=await fetch('/api/google-jobs',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({title,location,cursor}),
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok||!Array.isArray(data?.jobs))throw new Error(data?.error||'Google Jobs search is unavailable.');
  return data;
}
