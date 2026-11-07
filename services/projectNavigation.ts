import type {ProjectState} from '../types';
export async function loadStartupProject(list: {id:string}[], load:(id:string)=>Promise<ProjectState>, save:(project:ProjectState)=>Promise<unknown>, createDemo:()=>ProjectState):Promise<ProjectState> {
 if(list.length) return {...await loadFullProject(list[0].id,load),stage:'canvas'};
 const demo=createDemo();
 await save(demo);
 return demo;
}
export async function createAndOpenProject<T>(project:T,save:(project:T)=>Promise<unknown>,open:(project:T)=>unknown):Promise<void> {
 await save(project);
 await open(project);
}
export function hasActiveProjectWork(project:ProjectState):boolean {
 return !!project.isParsingScript || (project.shots||[]).some(shot => (shot.keyframes||[]).some(frame=>frame.status==='generating') || shot.interval?.status==='generating');
}
export async function prepareProjectExit(project:ProjectState,save:(project:ProjectState)=>Promise<unknown>,current:()=>ProjectState|null=()=>project):Promise<void> {
 if(hasActiveProjectWork(project))throw new Error('项目仍有生成任务进行中或状态待确认，请先等待或处理任务，再返回项目列表。');
 if(current()!==project)throw new Error('保存期间项目发生变化，请稍后再次返回项目列表。');
 await save(project);
 if(current()!==project)throw new Error('保存期间项目发生变化，请稍后再次返回项目列表。');
}
export async function loadFullProject(id:string,load:(id:string)=>Promise<ProjectState>):Promise<ProjectState> {
 const project=await load(id);
 if(!project||project.id!==id||!Array.isArray(project.shots)||!Object.prototype.hasOwnProperty.call(project,'scriptData'))throw new Error('无法加载完整项目，请检查网络后重试。');
 return project;
}
