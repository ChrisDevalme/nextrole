const view = document.querySelector('#view');
const modal = document.querySelector('#modal');
const statuses = ['Saved', 'Applied', 'Interview', 'Offer', 'Closed'];
const pages = [['overview','◈','Overview'],['discover','⌕','Find jobs'],['tracker','▤','Applications'],['outreach','✉','Outreach'],['resume','▧','Resume studio'],['planner','◷','Planner']];
const starter = [
  {id:'demo1',title:'Product Designer',company:'Evergreen Studio',location:'Remote',status:'Saved',description:'Design accessible experiences, lead user research, and prototype workflows in Figma. Collaborate with engineering on design systems.'},
  {id:'demo2',title:'Brand Designer',company:'Fieldwork Labs',location:'New York, NY',status:'Applied',description:'Develop visual identities, present creative concepts, and collaborate with marketing. Experience with typography, Adobe Illustrator, and motion design.'},
  {id:'demo3',title:'UX Researcher',company:'Common Ground',location:'Hybrid',status:'Interview',description:'Plan usability testing, synthesize interview insights, and communicate findings to product teams.'}
].map(job=>({...job,source:'Sample',description:job.description,contacts:[],log:[]}));
const key = 'nextrole-v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
const state = saved ?? {jobs:starter,tasks:[],base:'',variants:{},linkedin:''};
const feedKey = 'nextrole-remote-ok-v2';
const searchKey = 'nextrole-search-v1';
const refreshInterval = 24 * 60 * 60 * 1000;
const pageSize = 12;
let resultPage = 1;
const feedSources = [
  {name:'Remote OK', key:feedKey, load:loadRemote},
  {name:'Jobicy', key:'nextrole-jobicy-v1', load:loadJobicy},
  {name:'Remotive', key:'nextrole-remotive-v1', load:loadRemotive},
  {name:'Arbeitnow', key:'nextrole-arbeitnow-v1', load:loadArbeitnow},
];
for(const source of feedSources){
  source.cache={jobs:[],updatedAt:0};
  try {
    const cached=JSON.parse(localStorage.getItem(source.key));
    if(Array.isArray(cached?.jobs)&&Number.isFinite(cached.updatedAt))source.cache=cached;
  }catch {}
}
let feedError = '', refreshing = false, nextAttempt = 0;
function openFeedCache(){
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){resolve(null);return;}
    const request=indexedDB.open('nextrole-feeds',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('feeds');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>resolve(null);
  }).catch(()=>null);
}
const feedDatabase=openFeedCache();
async function feedCacheRequest(action,mode){
  const db=await feedDatabase;
  if(!db)return null;
  return new Promise((resolve,reject)=>{
    const request=action(db.transaction('feeds',mode).objectStore('feeds'));
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  }).catch(()=>null);
}
const feedReady=Promise.all(feedSources.map(async source=>{
  const cached=await feedCacheRequest(store=>store.get(source.key),'readonly');
  if(Array.isArray(cached?.jobs)&&cached.updatedAt>source.cache.updatedAt)source.cache=cached;
}));
const defaultTitle = 'Software Engineer';
let search = {keyword:defaultTitle,location:'',minPay:'',maxPay:'',fresh:false,source:''};
try {search = {...search,...JSON.parse(localStorage.getItem(searchKey))};} catch {}
let trackerFilter = 'All', toastTimer;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const safe = value => {try { const url=new URL(value); return ['https:','http:'].includes(url.protocol)?url.href:''; } catch {return '';}};
const urlLink = (url,label)=>safe(url)?`<a class="button secondary" href="${esc(safe(url))}" target="_blank" rel="noopener noreferrer">${label}</a>`:'';
const day = value => value ? new Date(value+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'No date';
const uuid = ()=>crypto.randomUUID();
const findJob = id=>state.jobs.find(job=>job.id===id);
function notify(message) {
  const toast=document.querySelector('#toast');
  toast.textContent=message;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>toast.textContent='',3900);
}
function persist(){try{localStorage.setItem(key,JSON.stringify(state));}catch{notify('Browser storage is unavailable. Changes will last until this page closes.');}}
function formData(form){return Object.fromEntries(new FormData(form));}
function dialog(title,html){modal.innerHTML=`<div class="heading"><h2 id="dialog-title">${esc(title)}</h2><button class="secondary" data-act="close" aria-label="Close dialog">✕</button></div>${html}`;if(!modal.open)modal.showModal();}
function jobRows(jobs){return jobs.length?jobs.map(job=>`<div class="row"><div class="identity"><span class="mark">${esc(job.company.slice(0,2).toUpperCase())}</span><div><h3>${esc(job.title)}</h3><small>${esc(job.company)} · ${esc(job.location||job.source)}${job.source==='Sample'?' · Sample role':''}</small></div></div><div class="inline"><span class="tag">${esc(job.status)}</span><button class="secondary" data-act="detail" data-id="${esc(job.id)}">View</button></div></div>`).join(''):'<p class="empty">No jobs here yet.</p>';}
function taskRows(tasks){return tasks.length?tasks.map(task=>`<div class="row"><label class="check"><input type="checkbox" data-task="${esc(task.id)}" ${task.done?'checked':''}><span class="${task.done?'task-done':''}">${esc(task.title)}<br><small>${day(task.date)}${findJob(task.job)?' · '+esc(findJob(task.job).company):''}</small></span></label><button class="secondary" data-act="remove-task" data-id="${esc(task.id)}">Remove</button></div>`).join(''):'<p class="empty">No tasks scheduled.</p>';}
const sortedTasks=()=>[...state.tasks].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
function overview(){return `<section class="hero"><div class="eyebrow">Your job search</div><h1>Make your next move.</h1><p>Find opportunities, build relationships, and keep every application moving.</p><a class="button" href="#discover">Explore jobs</a></section><section class="stats" aria-label="Application counts">${statuses.slice(0,4).map(status=>`<div class="card"><small>${status==='Interview'?'Interviews':status==='Offer'?'Offers':status}</small><strong class="stat">${state.jobs.filter(job=>job.status===status).length}</strong></div>`).join('')}</section><div class="grid"><section class="panel"><div class="heading"><h2>Recent applications</h2><a href="#tracker">View all</a></div>${jobRows(state.jobs.slice(0,5))}</section><section class="panel"><div class="heading"><h2>Coming up</h2><a href="#planner">Open planner</a></div>${taskRows(sortedTasks().filter(task=>!task.done).slice(0,4))}</section></div>`;}
const words = value=>String(value||'').toLowerCase().match(/[a-z0-9]+/g)||[];
const engineeringTitle = /\b(?:software|full[ -]?stack|front[ -]?end|back[ -]?end|web|mobile|platform|devops|sre|ios|android|application)\b.*\b(?:engineer|developer)s?\b|\b(?:engineer|developer)s?\b.*\b(?:software|front[ -]?end|back[ -]?end|full[ -]?stack|mobile|platform|web|devops|ios|android)\b/i;
const formatPay = amount=>new Intl.NumberFormat(undefined,{maximumFractionDigits:0}).format(amount);
const payValue = amount=>Number.isFinite(Number(amount))&&Number(amount)>0?Number(amount):null;
function payLabel(job){
  if(job.minPay && job.maxPay && job.minPay!==job.maxPay)return formatPay(job.minPay)+'–'+formatPay(job.maxPay);
  if(job.minPay)return (job.maxPay?'':'From ')+formatPay(job.minPay);
  return job.maxPay?'Up to '+formatPay(job.maxPay):'Salary unavailable';
}
function matchingJobs() {
  const title = words(search.keyword);
  const location = words(search.location);
  const min = Number(search.minPay);
  const max = Number(search.maxPay);
  const cutoff = Date.now() - refreshInterval;
  return feedSources.flatMap(source=>source.cache.jobs).filter(job=>{
    const titleWords = words(job.title);
    const locationWords = words(job.location);
    const titleMatch = title.every(term=>titleWords.some(word=>word.startsWith(term)));
    const relatedEngineering = title.join(' ')==='software engineer' && engineeringTitle.test(job.title);
    const salaryMatch = (!min || (job.maxPay ?? job.minPay) >= min) && (!max || ((job.minPay ?? job.maxPay)>0 && (job.minPay ?? job.maxPay)<=max));
    return (!search.source || job.source===search.source) && (titleMatch || relatedEngineering) && location.every(term=>locationWords.some(word=>word.startsWith(term))) && salaryMatch && (!search.fresh || job.postedAt >= cutoff);
  }).sort((a,b)=>b.postedAt-a.postedAt);
}
function discover(){
  const allJobs = matchingJobs();
  const totalPages = Math.max(1,Math.ceil(allJobs.length/pageSize));
  resultPage = Math.min(resultPage,totalPages);
  const start = (resultPage-1)*pageSize;
  const jobs = allJobs.slice(start,start+pageSize);
  const pagination = totalPages>1?`<nav class="inline job-pages" aria-label="Job result pages"><button class="secondary" data-act="page" data-id="${resultPage-1}" ${resultPage===1?'disabled':''}>Previous</button><span>Page ${resultPage} of ${totalPages}</span><button class="secondary" data-act="page" data-id="${resultPage+1}" ${resultPage===totalPages?'disabled':''}>Next</button></nav>`:'';

  const {keyword,location,minPay,maxPay,fresh,source}=search;
  const params = new URLSearchParams({keywords:keyword,location});
  const google = new URLSearchParams({q:[keyword||'jobs',location].filter(Boolean).join(' '),udm:'8'});
  const updated = feedSources.filter(source=>source.cache.updatedAt).map(source=>source.name+' '+new Date(source.cache.updatedAt).toLocaleString()).join(' · ');
  const resultStatus = jobs.length ? `Showing ${start+1}–${start+jobs.length} of ${allJobs.length} matching jobs.` : 'No jobs match these filters. Try a broader title or open Google Jobs.';
  const status = refreshing ? 'Checking for new listings…' : updated ? resultStatus : 'The feeds have not loaded yet.';
  return `<h1>Find jobs</h1><p class="muted">Search for your next role and save promising listings to Applications.</p>
  <section class="panel"><h2>Job search</h2><form id="search-form" class="stack"><div class="search-fields">
  <label>Job title<input name="keyword" value="${esc(keyword)}" placeholder="Any job title"></label>
  <label>Location<input name="location" value="${esc(location)}" placeholder="City, country, or remote"></label>
  <label>Minimum salary<input type="number" name="minPay" value="${esc(minPay)}" min="1" step="1" placeholder="e.g. 100000"></label>
  <label>Maximum salary<input type="number" name="maxPay" value="${esc(maxPay)}" min="1" step="1" placeholder="Any maximum"></label>
  <label>Job board<select name="source"><option value="">All boards</option>${feedSources.map(board=>`<option ${source===board.name?'selected':''}>${board.name}</option>`).join('')}</select></label></div>
  <label class="check filter-check"><input type="checkbox" name="fresh" ${fresh?'checked':''}>Posted in the last 24 hours</label><div><button>Apply and remember filters</button></div></form>
  <p class="muted feed-status">Salary and posting-date filters apply to the in-app results. Salary uses Remote OK’s reported figures and Jobicy’s annual USD ranges. Remotive pay is displayed as published. Listings without comparable pay are excluded when a range is set.</p></section>
  <div class="grid"><section class="panel"><div class="heading"><h2 id="job-results" tabindex="-1">Job results</h2><button class="secondary" data-act="refresh" ${refreshing?'disabled':''}>Refresh now</button></div>
  <p class="muted feed-status" role="status">${esc(status)}${feedError?'<br>'+esc(feedError):''}${updated?'<br>Last updated · '+esc(updated):''}</p>
  ${jobs.map(job=>`<div class="row"><div><h3>${esc(job.title)}</h3><small>${esc(job.company)} · ${esc(job.location)} · ${esc(job.source)}${job.postedAt?' · '+esc(new Date(job.postedAt).toLocaleDateString()):''}<br>${esc(job.salaryText||payLabel(job))}</small></div><div class="inline">${urlLink(job.url,'View on '+esc(job.source))}<button data-act="import" data-id="${esc(job.id)}" ${alreadySaved(job)?'disabled':''}>${alreadySaved(job)?'Saved':'Save'}</button></div></div>`).join('')}${pagination}</section>
  <section class="panel guide"><h2>Search more boards</h2><p>Use your title and location to find remote, hybrid, and on-site roles. Save a posting here to track it.</p><div class="actions"><a class="button" href="https://www.google.com/search?${esc(google)}" target="_blank" rel="noopener noreferrer">Open Google Jobs</a>${urlLink('https://www.linkedin.com/jobs/search/?'+params,'LinkedIn Jobs')}${urlLink('https://www.indeed.com/jobs?'+new URLSearchParams({q:keyword,l:location}),'Indeed')}${urlLink('https://www.dice.com/jobs?'+new URLSearchParams({q:keyword,location}),'Dice')}${urlLink('https://wellfound.com/jobs','Wellfound')}${urlLink('https://www.usajobs.gov/Search/Results?'+new URLSearchParams({k:keyword,l:location}),'USAJOBS')}</div><button class="secondary" data-act="add">Add a posting</button><p class="muted feed-status">The in-app feeds refresh every 24 hours while NextRole is open and checks again when you return.</p></section></div>`;
}
const alreadySaved = job=>state.jobs.some(item=>item.id===job.id||safe(item.url)===job.url);
function tracker(){return `<h1>Applications</h1><p class="muted">Track each opportunity from saved posting to offer.</p><section class="panel"><div class="heading"><label class="inline">Stage <select id="tracker-filter">${['All',...statuses].map(status=>`<option ${status===trackerFilter?'selected':''}>${status}</option>`).join('')}</select></label>${state.jobs.some(job=>job.source==='Sample')?'<button class="secondary" data-act="remove-demo">Remove sample jobs</button>':''}</div>${jobRows(state.jobs.filter(job=>trackerFilter==='All'||job.status===trackerFilter))}</section>`;}
function jobOptions(selected=''){return state.jobs.map(job=>`<option value="${esc(job.id)}" ${job.id===selected?'selected':''}>${esc(job.title)} at ${esc(job.company)}</option>`).join('');}
function outreach(){const jobs=state.jobs.filter(job=>job.contacts.length||job.log.length);return `<h1>Outreach</h1><p class="muted">Find recruiting contacts, draft messages, and log conversations.</p><div class="grid"><section class="panel"><h2>Contacts and activity</h2>${jobs.length?jobs.map(job=>`<div class="row"><div><h3>${esc(job.company)}</h3><small>${job.contacts.length} contacts · ${job.log.length} logged messages</small></div><button class="secondary" data-act="detail" data-id="${esc(job.id)}">Open job</button></div>`).join(''):'<p class="empty">Open a saved job to find or add a contact.</p>'}<a href="#tracker">View applications</a></section><section class="panel"><h2>LinkedIn profile</h2><form id="profile-form" class="stack"><label>Your public profile URL<input type="url" name="linkedin" value="${esc(state.linkedin)}" placeholder="https://www.linkedin.com/in/your-name"><small>Include this link in your outreach drafts.</small></label><div class="actions"><button>Save profile</button>${urlLink(state.linkedin,'Open profile')}</div></form></section></div>`;}
function resume(){return `<h1>Resume studio</h1><p class="muted">Keep a master resume and create an editable version for each role.</p><div class="grid"><section class="panel"><h2>Master resume</h2><form id="resume-form" class="stack"><label>Import plain-text resume<input type="file" id="resume-file" accept=".txt,.md,text/plain,text/markdown"><small>For PDF or Word resumes, paste the text below.</small></label><label>Resume text<textarea name="base" rows="13" placeholder="Paste your experience, education, and skills here.">${esc(state.base)}</textarea></label><div><button>Save master resume</button></div></form></section><section class="panel guide"><h2>Tailor to a role</h2>${state.jobs.length?`<form id="tailor-form" class="stack"><label>Target job<select name="job">${jobOptions()}</select></label><div><button>Open tailored draft</button></div></form>`:'<p>Save a job first to create a tailored version.</p>'}<p class="muted">Review role keywords and suggested bullets from your existing resume before exporting.</p></section></div>`;}
function planner(){return `<h1>Planner</h1><p class="muted">Schedule applications, follow-ups, interview prep, and skill practice.</p><div class="grid"><section class="panel"><h2>Your tasks</h2>${taskRows(sortedTasks())}</section><section class="panel"><h2>Add a task</h2>${taskForm()}</section></div>`;}
function taskForm(job='',title=''){return `<form id="task-form" class="stack"><label>Task<input name="title" required maxlength="160" value="${esc(title)}"></label><label>Due date<input type="date" name="date"></label><label>Related job<select name="job"><option value="">None</option>${jobOptions(job)}</select></label><div><button>Save task</button></div></form>`;}
function render(){let page=location.hash.slice(1);if(!pages.some(([id])=>id===page))page='overview';document.querySelector('#nav').innerHTML=pages.map(([id,icon,name])=>`<a href="#${id}" ${id===page?'aria-current="page"':''}><i aria-hidden="true">${icon}</i>${name}</a>`).join('');view.innerHTML=({overview,discover,tracker,outreach,resume,planner})[page]();}
const skillList=['Accessibility','Adobe Illustrator','Agile','Analytics','AWS','Brand strategy','Communication','Copywriting','CSS','Data analysis','Design systems','Excel','Figma','Git','Google Analytics','HTML','Interviewing','Java','JavaScript','Leadership','Machine learning','Marketing','Motion design','Node.js','Photoshop','Project management','Prototyping','Python','React','Research','Sales','SEO','SQL','Stakeholder management','Tableau','Typography','TypeScript','User research','Usability testing','UX','Wireframing'];
const includesSkill=(body,skill)=>new RegExp('(^|[^\\w])'+skill.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=$|[^\\w])','i').test(body);
function skills(job){return skillList.filter(skill=>includesSkill(job.description,skill)).filter((skill,_,all)=>skill!=='Research'||!all.includes('User research'));}
const linkedinAudiences = {
  recruiter:{label:'Recruiter',search:'recruiter talent acquisition',ask:job=>`Are you the right person to ask about the ${job.title} opening, or could you point me to the recruiter who owns it?`},
  manager:{label:'Hiring manager',search:'hiring manager lead',ask:()=>`What would you want the person in this role to accomplish in their first few months? I’d appreciate any perspective on the team’s priorities.`},
  peer:{label:'Teammate',search:'',ask:()=>`I’d love to hear what the day-to-day work on the team is like. If you’re open to it, could I ask you a quick question about your experience?`},
};
function linkedinPeople(job,audience){
  return 'https://www.linkedin.com/search/results/people/?'+new URLSearchParams({keywords:[job.company,job.title,audience.search].filter(Boolean).join(' ')});
}
function linkedinMessage(job,audience){
  const intros={
    recruiter:`I’m interested in the ${job.title} opening at ${job.company}. My background includes [add a relevant achievement or project].`,
    manager:`I’m exploring the ${job.title} role at ${job.company}. I’ve worked on [add a comparable project and its outcome], and I’d like to learn more about what your team is building.`,
    peer:`I’m exploring the ${job.title} opening at ${job.company} and wanted to reach out to someone who does similar work.`,
  };
  return `Hi [Name],\n\n${intros[audience]} ${linkedinAudiences[audience].ask(job)}\n\nThanks,\n[Your name]`;
}
function linkedinDraft(job,key){
  const audience=linkedinAudiences[key];
  dialog('LinkedIn message · '+audience.label,`<p class="muted">${esc(job.title)} at ${esc(job.company)}</p>
  <form id="linkedin-draft-form" class="stack" data-id="${esc(job.id)}" data-audience="${key}">
  <label>Recipient name <small>Optional for your outreach log</small><input name="recipient" maxlength="160" placeholder="${audience.label} name"></label>
  <label>Message<textarea name="message" required rows="9">${esc(linkedinMessage(job,key))}</textarea></label>
  <div class="actions"><button type="button" class="secondary" data-act="detail" data-id="${esc(job.id)}">Back to job</button>${urlLink(linkedinPeople(job,audience),'Find '+audience.label.toLowerCase()+' on LinkedIn')}
  <button type="button" class="secondary" data-act="copy">Copy message</button><button>Log as sent</button></div>
  </form>`);
}
function detail(job) {
  const terms=skills(job);
  const recruiterUrl='https://www.linkedin.com/search/results/people/?keywords='+encodeURIComponent(job.company+' recruiter '+job.title);
  const hiringUrl='https://www.linkedin.com/search/results/people/?keywords='+encodeURIComponent(job.company+' hiring manager '+job.title);
  dialog(job.title,`<div class="detail"><p class="muted">${esc(job.company)} · ${esc(job.location||job.source)} · ${esc(job.source)}</p><label class="inline">Stage <select id="job-stage" data-id="${esc(job.id)}">${statuses.map(status=>`<option ${job.status===status?'selected':''}>${status}</option>`).join('')}</select></label><div class="actions">${urlLink(job.url,'Open posting')}<button class="secondary" data-act="edit" data-id="${esc(job.id)}">Edit job</button><button data-act="tailor" data-id="${esc(job.id)}">Tailor resume</button><button class="secondary" data-act="task" data-id="${esc(job.id)}">Plan follow-up</button></div>
  <h3>Job description</h3><p class="description">${esc(job.description||'Add a description to get role-specific resume and skill suggestions.')}</p>
  <h3>Skills to review</h3>${terms.length?`<div class="rows">${terms.map(skill=>`<div class="row"><span>${esc(skill)} ${includesSkill(state.base,skill)?'<small>· In master resume</small>':''}</span><div class="inline">${urlLink('https://www.google.com/search?q='+encodeURIComponent(skill+' tutorial exercises'),'Resources')}<button class="secondary" data-act="task" data-id="${esc(job.id)}" data-title="${esc('Practice '+skill)}">Plan practice</button></div></div>`).join('')}</div>`:'<p class="muted">No skills in the supported keyword list were found.</p>'}
  <h3>LinkedIn outreach</h3><div class="actions">${Object.entries(linkedinAudiences).map(([key,audience])=>`<button class="secondary" data-act="linkedin-draft" data-id="${esc(job.id)}" data-audience="${key}">${audience.label} message</button>`).join('')}</div>
  <h3>Recruiting contacts</h3><div class="actions">${urlLink(recruiterUrl,'Find recruiters')}${urlLink(hiringUrl,'Find hiring managers')}<button class="secondary" data-act="contact" data-id="${esc(job.id)}">Add contact</button></div>${job.contacts.map(contact=>`<div class="row"><div><h3>${esc(contact.name)}</h3><small>${esc(contact.role)} ${esc(contact.email)}</small></div><button data-act="draft" data-id="${esc(job.id)}" data-contact="${esc(contact.id)}">Draft message</button></div>`).join('')}
  ${job.log.length?`<h3>Logged outreach</h3>${job.log.map(item=>`<p class="description"><strong>${esc(item.name)} · ${esc(item.channel)}</strong> · ${esc(new Date(item.sent).toLocaleDateString())}<br>${esc(item.subject)}<br>${esc(item.message)}</p>`).join('')}` : ''}</div>`);
}
function editJob(job){dialog(job?'Edit job':'Add a job',`<form id="job-form" class="stack" data-id="${esc(job?.id)}"><label>Job title<input name="title" required maxlength="160" value="${esc(job?.title)}"></label><label>Company<input name="company" required maxlength="120" value="${esc(job?.company)}"></label><label>Location<input name="location" value="${esc(job?.location)}"></label><label>Posting URL<input type="url" name="url" value="${esc(job?.url)}"></label><label>Job description<textarea name="description" rows="5">${esc(job?.description)}</textarea></label><div><button>Save job</button></div></form>`);}
function addContact(job){dialog('Add recruiting contact',`<form id="contact-form" class="stack" data-id="${esc(job.id)}"><label>Name<input name="name" required></label><label>Role<input name="role" placeholder="Recruiter or hiring manager"></label><label>Work email<input name="email" type="email"></label><label>LinkedIn profile URL<input name="profile" type="url"></label><div><button>Save contact</button></div></form>`);}
function draft(job,contact){const message=`Hi ${contact.name},\n\nI’m interested in the ${job.title} role at ${job.company}. My experience with [relevant skill or project] aligns with [specific responsibility]. Would you be open to sharing what the team is looking for in this hire?\n\nThank you,\n[Your name]${state.linkedin?'\n'+state.linkedin:''}`;dialog('Draft outreach',`<form id="draft-form" class="stack" data-id="${esc(job.id)}" data-contact="${esc(contact.id)}"><label>Subject<input name="subject" required value="${esc(job.title+' at '+job.company)}"></label><label>Message<textarea name="message" required rows="9">${esc(message)}</textarea></label><label>Channel for outreach log<select name="channel">${contact.email?'<option>Email</option>':''}<option>LinkedIn</option><option>Other</option></select></label><div class="actions">${contact.email?'<button type="button" class="secondary" data-act="email">Open email composer</button>':''}<button type="button" class="secondary" data-act="copy">Copy message</button>${urlLink(contact.profile||'https://www.linkedin.com/messaging/','Open LinkedIn')}<button>Log as sent</button></div></form>`);}
function tailor(job){
  const terms=skills(job);
  const matches=state.base.split('\n').filter(line=>line.trim()&&terms.some(term=>includesSkill(line,term)));
  dialog('Tailor resume',`<p class="muted">${esc(job.title)} at ${esc(job.company)}</p><p><strong>Role keywords</strong> ${terms.length?terms.map(esc).join(', '):'Add a detailed description to find keywords.'}</p>${matches.length?`<details><summary>Matching lines from your master resume</summary><ul>${matches.map(line=>`<li>${esc(line)}</li>`).join('')}</ul></details>`:''}<form id="variant-form" class="stack" data-id="${esc(job.id)}"><label>Editable draft<textarea name="text" rows="12" required>${esc(state.variants[job.id]??state.base)}</textarea></label><div class="actions"><button>Save version</button><button type="button" class="secondary" data-act="download" data-id="${esc(job.id)}">Download resume</button></div></form>`);
}
function htmlToText(raw){
  const first = new DOMParser().parseFromString(raw.replace(/<\/?(?:p|li|br|div|h[1-6])\b[^>]*>/gi,'\n'),'text/html');
  const second = new DOMParser().parseFromString((first.body.textContent||'').replace(/<\/?(?:p|li|br|div|h[1-6])\b[^>]*>/gi,'\n'),'text/html');
  return (second.body.textContent||'').replace(/\n{3,}/g,'\n\n').trim().slice(0,40000);
}
function parseRemoteJobs(payload) {
  if (!Array.isArray(payload) || !payload[0]?.legal) throw new Error('Unexpected feed response');
  const jobs = new Map();
  for (const row of payload.slice(1)) {
    if (!row?.id || typeof row.position !== 'string' || typeof row.company !== 'string') continue;
    const url = safe(row.url);
    if (!url || new URL(url).hostname !== 'remoteok.com') continue;
    const id = 'remoteok-'+row.id;
    const postedAt = Date.parse(row.date) || (Number(row.epoch)*1000) || 0;
    jobs.set(id,{id,title:row.position,company:row.company,location:row.location||'Remote · eligibility in posting',
      description:htmlToText(String(row.description||'')),tags:Array.isArray(row.tags)?row.tags:[],
      minPay:payValue(row.salary_min),maxPay:payValue(row.salary_max),postedAt,url,source:'Remote OK',status:'Saved',contacts:[],log:[]});
  }
  return [...jobs.values()].sort((a,b)=>b.postedAt-a.postedAt);
}
function renderFeed() {
  if(location.hash !== '#discover')return;
  const filters=document.querySelector('#search-form');
  const active=document.activeElement;
  const draft=filters ? formData(filters) : null;
  render();
  if(!draft)return;
  const updated=document.querySelector('#search-form');
  updated.elements.keyword.value=draft.keyword;
  updated.elements.location.value=draft.location;
  updated.elements.minPay.value=draft.minPay;
  updated.elements.maxPay.value=draft.maxPay;
  updated.elements.source.value=draft.source;
  updated.elements.fresh.checked=Boolean(draft.fresh);
  if(filters.contains(active) && active.name)updated.elements[active.name]?.focus();
}
async function getFeed(url, signal){
  const response=await fetch(url,{cache:'no-store',signal});
  if(!response.ok)throw new Error('Feed unavailable');
  return response.json();
}
async function loadRemote(){
  return parseRemoteJobs(await getFeed('https://remoteok.com/api',AbortSignal.timeout(12000)));
}
async function loadJobicy(){
  const url=new URL('https://jobicy.com/api/jobs?count=100');
  const signal=AbortSignal.timeout(30000);
  const jobs=new Map();
  const cursors=new Set();
  do {
    const data=await getFeed(url,signal);
    if(!Array.isArray(data?.jobs))throw new Error('Unexpected Jobicy response');
    for(const row of data.jobs){
      const link=safe(row?.url);
      if(!row?.id || typeof row.jobTitle!=='string' || typeof row.companyName!=='string' || !link || new URL(link).hostname!=='jobicy.com')continue;
      const comparablePay=row.salaryCurrency==='USD'&&row.salaryPeriod==='yearly';
      const id='jobicy-'+row.id;
      jobs.set(id,{id,title:row.jobTitle,company:row.companyName,location:row.jobGeo||'Remote · eligibility in posting',
        description:htmlToText(String(row.jobDescription||row.jobExcerpt||'')),
        minPay:comparablePay?payValue(row.salaryMin):null,maxPay:comparablePay?payValue(row.salaryMax):null,
        postedAt:Date.parse(row.pubDate)||0,url:link,source:'Jobicy',status:'Saved',contacts:[],log:[]});
    }
    if(data.nextCursor==null)break;
    if(typeof data.nextCursor!=='string'||cursors.has(data.nextCursor))throw new Error('Invalid Jobicy cursor');
    cursors.add(data.nextCursor);
    url.searchParams.set('cursor',data.nextCursor);
  }while(true);
  return [...jobs.values()];
}
function normalizeBoardJob(source,id,url,title,company,location,description,postedAt,salaryText=''){
  const link=safe(url);
  if(!id || typeof title!=='string' || typeof company!=='string' || !link)return null;
  return {id:source.toLowerCase()+'-'+id,url:link,title,company,location:location||'See posting',
    description:htmlToText(String(description||'')),postedAt,salaryText,source,status:'Saved',contacts:[],log:[]};
}
async function loadRemotive(){
  const data=await getFeed('https://remotive.com/api/remote-jobs',AbortSignal.timeout(12000));
  if(!Array.isArray(data.jobs))throw new Error('Unexpected Remotive response');
  return data.jobs.map(row=>normalizeBoardJob('Remotive',row.id,row.url,row.title,row.company_name,
    row.candidate_required_location,row.description,Date.parse(row.publication_date)||0,row.salary)).filter(Boolean);
}
async function loadArbeitnow(){
  const endpoint='https://www.arbeitnow.com/api/job-board-api';
  const signal=AbortSignal.timeout(25000);
  const jobs=new Map();
  for(let page=1;page<=3;page++){
    const data=await getFeed(endpoint+'?page='+page,signal);
    if(!Array.isArray(data.data))throw new Error('Unexpected Arbeitnow response');
    for(const row of data.data){
      const location=[row.location,row.remote?'Remote':''].filter(Boolean).join(' · ');
      const job=normalizeBoardJob('Arbeitnow',row.slug,row.url,row.title,row.company_name,location,row.description,Number(row.created_at)*1000||0);
      if(job)jobs.set(job.id,job);
    }
    if(!data.links?.next)break;
  }
  return [...jobs.values()];
}
async function refreshFeed(force=false) {
  await feedReady;
  if(refreshing || (!force && Date.now()<nextAttempt))return;
  const due=feedSources.filter(source=>force||Date.now()-source.cache.updatedAt>=refreshInterval);
  if(!due.length)return;
  refreshing=true;
  feedError='';
  renderFeed();
  const results=await Promise.allSettled(due.map(async source=>{
    const jobs=await source.load();
    source.cache={jobs,updatedAt:Date.now()};
    await feedCacheRequest(store=>store.put(source.cache,source.key),'readwrite');
  }));
  const unavailable=due.filter((source,index)=>results[index].status==='rejected').map(source=>source.name);
  nextAttempt=unavailable.length?Date.now()+60*60*1000:0;
  if(unavailable.length)feedError='Could not refresh '+unavailable.join(' and ')+'. Showing available listings.';
  refreshing=false;
  renderFeed();
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('button[data-act]');if(!button)return;
  const {act,id,contact,title}=button.dataset;
  const job=findJob(id);
  if(act==='add')editJob();
  if(act==='close')modal.close();
  if(act==='detail')detail(job);
  if(act==='edit')editJob(job);
  if(act==='contact')addContact(job);
  if(act==='linkedin-draft')linkedinDraft(job,button.dataset.audience);
  if(act==='draft')draft(job,job.contacts.find(person=>person.id===contact));
  if(act==='tailor')tailor(job);
  if(act==='task')dialog('Plan a task',taskForm(id,title||'Follow up with '+job.company));
  if(act==='refresh')void refreshFeed(true);
  if(act==='page'){
    resultPage=Number(id);
    renderFeed();
    document.querySelector('#job-results').focus();
  }
  if(act==='import'){const listing=feedSources.flatMap(source=>source.cache.jobs).find(item=>item.id===id);if(listing&&!alreadySaved(listing)){state.jobs.unshift(listing);persist();button.textContent='Saved';button.disabled=true;notify('Job saved to Applications.');}}
  if(act==='remove-demo'){if(!confirm('Remove sample jobs and their related tasks and drafts?'))return;const ids=new Set(state.jobs.filter(item=>item.source==='Sample').map(item=>item.id));state.jobs=state.jobs.filter(item=>!ids.has(item.id));state.tasks=state.tasks.filter(item=>!ids.has(item.job));ids.forEach(sampleId=>delete state.variants[sampleId]);persist();render();}
  if(act==='remove-task'){state.tasks=state.tasks.filter(task=>task.id!==id);persist();render();}
  if(act==='download'){const text=modal.querySelector('[name=text]').value;if(!text.trim()){notify('Enter resume text to download.');return;}const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));link.download=(job.company+'-'+job.title).replace(/[^a-z0-9]+/gi,'-')+'-resume.txt';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
  if(act==='copy'){const field=modal.querySelector('[name=message]');try{await navigator.clipboard.writeText(field.value);notify('Message copied.');}catch{field.select();notify('Message selected for copying.');}}
  if(act==='email'){const form=modal.querySelector('form');if(!form.reportValidity())return;const data=formData(form);const recipient=findJob(form.dataset.id).contacts.find(person=>person.id===form.dataset.contact);location.href='mailto:'+encodeURIComponent(recipient.email)+'?subject='+encodeURIComponent(data.subject)+'&body='+encodeURIComponent(data.message);}
});
document.addEventListener('submit',event=>{
  const form=event.target;
  event.preventDefault();
  if(form.id==='search-form'){
    const filters=formData(form);
    if(filters.minPay && filters.maxPay && Number(filters.minPay)>Number(filters.maxPay)){
      notify('Minimum salary must be at or below maximum salary.');
      form.elements.maxPay.focus();
      return;
    }
    resultPage=1;
    search={...filters,keyword:filters.keyword.trim(),location:filters.location.trim(),fresh:Boolean(filters.fresh)};
    try {localStorage.setItem(searchKey,JSON.stringify(search));}catch {notify('Filters are applied for this visit. Browser storage is unavailable.');}
    render();
    return;
  }
  const data=formData(form),job=findJob(form.dataset.id);
  let message='Changes saved.';
  if(form.id==='job-form'){
    data.title=data.title.trim();data.company=data.company.trim();
    if(!data.title||!data.company){notify('Enter a title and company.');return;}
    if(data.url&&!safe(data.url)){notify('Use an HTTP or HTTPS posting URL.');return;}
    if(data.url&&state.jobs.some(item=>item.id!==job?.id&&safe(item.url)===safe(data.url))){notify('A job with this URL is already saved.');return;}
    const host=data.url?new URL(data.url).hostname:'';
    const source=job?.source||(host.endsWith('.linkedin.com')||host==='linkedin.com'?'LinkedIn':host.endsWith('.indeed.com')||host==='indeed.com'?'Indeed':'Manual');
    if(job)Object.assign(job,data);
    else state.jobs.unshift({...data,id:uuid(),source,status:'Saved',contacts:[],log:[]});
    message='Job saved.';
  }
  if(form.id==='task-form'){if(!data.title.trim()){notify('Enter a task name.');return;}state.tasks.push({...data,id:uuid(),done:false});message='Task saved to Planner.';}
  if(form.id==='profile-form'){
    const url=safe(data.linkedin);
    if(data.linkedin&&(!url||!/^https?:\/\/(?:[a-z]+\.)?linkedin\.com\/in\/[\w%-]+\/?(?:[?#].*)?$/i.test(url))){notify('Enter a LinkedIn public profile URL.');return;}
    state.linkedin=url;
  }
  if(form.id==='contact-form'){
    if(!data.name.trim()||(!data.email&&!safe(data.profile))||(data.profile&&!safe(data.profile))){notify('Enter a name and a work email or valid profile URL.');return;}
    job.contacts.push({...data,id:uuid()});
  }
  if(form.id==='draft-form'){const person=job.contacts.find(item=>item.id===form.dataset.contact);job.log.unshift({...data,name:person.name,sent:new Date().toISOString()});message='Outreach logged.';}
  if(form.id==='linkedin-draft-form'){
    if(!data.message.trim()){notify('Enter a message to log.');return;}
    const audience=linkedinAudiences[form.dataset.audience];
    job.log.unshift({name:data.recipient.trim()||audience.label,channel:'LinkedIn',subject:audience.label+' outreach',message:data.message,sent:new Date().toISOString()});
    message='LinkedIn outreach logged.';
  }
  if(form.id==='resume-form'){state.base=data.base;message='Master resume saved.';}
  if(form.id==='tailor-form'){tailor(findJob(data.job));return;}
  if(form.id==='variant-form'){state.variants[job.id]=data.text;message='Tailored version saved.';}
  persist();render();
  if(['contact-form','draft-form','linkedin-draft-form','job-form'].includes(form.id)&&job)detail(job);
  else if(form.id!=='variant-form'&&modal.open)modal.close();
  notify(message);
});
document.addEventListener('change',async event=>{
  const input=event.target;
  if(input.id==='tracker-filter'){trackerFilter=input.value;render();}
  if(input.id==='job-stage'){findJob(input.dataset.id).status=input.value;persist();render();notify('Stage updated.');}
  if(input.dataset.task){state.tasks.find(task=>task.id===input.dataset.task).done=input.checked;persist();render();}
  if(input.id==='resume-file'&&input.files[0]){
    const file=input.files[0];
    if(!/\.(txt|md)$/i.test(file.name)||file.size>500000){notify('Choose a plain-text or Markdown file under 500 KB.');return;}
    try{input.form.elements.base.value=await file.text();notify('Resume loaded. Save it to keep it here.');}catch{notify('Could not read that file.');}
  }
});
function checkFeed(){if(!document.hidden)void refreshFeed();}
window.addEventListener('hashchange',()=>{if(modal.open)modal.close();render();checkFeed();});
document.addEventListener('visibilitychange',checkFeed);
window.addEventListener('online',checkFeed);
setInterval(checkFeed,60000);
render();
void feedReady.then(()=>{renderFeed();checkFeed();});
