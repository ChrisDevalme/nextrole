const starter = [
  {id:'demo1',title:'Product Designer',company:'Evergreen Studio',location:'Remote',status:'Saved',description:'Design accessible experiences, lead user research, and prototype workflows in Figma. Collaborate with engineering on design systems.'},
  {id:'demo2',title:'Brand Designer',company:'Fieldwork Labs',location:'New York, NY',status:'Applied',description:'Develop visual identities, present creative concepts, and collaborate with marketing. Experience with typography, Adobe Illustrator, and motion design.'},
  {id:'demo3',title:'UX Researcher',company:'Common Ground',location:'Hybrid',status:'Interview',description:'Plan usability testing, synthesize interview insights, and communicate findings to product teams.'}
].map(job=>({...job,source:'Sample',description:job.description,contacts:[],log:[]}));
const key = 'nextrole-v1';
let saved;
try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
export const state = saved ?? {jobs:starter,tasks:[],base:'',variants:{},linkedin:'',profile:{name:''}};
export function saveWorkspace(){
  localStorage.setItem(key,JSON.stringify(state));
}
export function replaceWorkspace(workspace){
  localStorage.setItem(key,JSON.stringify(workspace));
  for(const field of Object.keys(state))delete state[field];
  Object.assign(state,workspace);
}

export { isWorkspace } from './workspace-schema.js';
