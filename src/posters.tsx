import {useEffect, useState, useSyncExternalStore} from "react";
import {Image, type ImageProps} from "expo-image";
import {artwork} from "./art";
import {read, write, scope, find, useStore} from "./store";
import {type Entry,resume} from "./model";

type Art = Awaited<ReturnType<typeof artwork>>;
type Saved = {ep:number; progress:number; url:string};
const listeners = new Set<()=>void>();
let revision = 0;
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function snapshot(){return revision}
function key(e:Entry){return scope()+"-poster-"+(e.mal ? "mal"+e.mal : e.id)}
const memory = new Map<string,Saved | null>();
function cached(e:Entry){
  const k=key(e);
  if(!memory.has(k)){
    try{memory.set(k,read<Saved|null>(k,null))}catch{memory.set(k,null)}
  }
  return memory.get(k);
}
export function initialEpisode(e:Entry,progress:number){
  const saved=cached(e);
  return progress===1 && saved?.progress===progress && saved.ep>0 &&
    (!e.total || saved.ep<=e.total) ? saved.ep : progress;
}
export function episodeArt(art:Art|undefined, ep:number){
  return art?.seasons.find(s=>s.first<=ep && ep<=s.last)?.image ||
    art?.rows.find(r=>r.ep===ep)?.image || art?.meta?.poster as string|undefined;
}
export function rememberPoster(e:Entry,ep:number,progress:number,url?:string){
  if(!url || !url.startsWith("https://"))return;
  const old=cached(e);
  if(old?.url===url && old.ep===ep && old.progress===progress)return;
  const value={ep,progress,url};
  memory.set(key(e),value);
  try{write(key(e),value)}catch{}
  revision++;
  listeners.forEach(fn=>fn());
}
const inflight=new Map<number,Promise<Art>>();
const recent=new Map<number,{at:number;art:Art}>();
export function loadArt(e:Entry){
  const hit=recent.get(e.id);
  if(hit && Date.now()-hit.at<1800000)return Promise.resolve(hit.art);
  const promise=inflight.get(e.id);
  if(promise)return promise;
  const p=artwork(e).then(art=>{
    if(recent.size>=10)recent.delete(recent.keys().next().value!);
    recent.set(e.id,{at:Date.now(),art});
    return art;
  }).finally(()=>inflight.delete(e.id));
  inflight.set(e.id,p);
  return p;
}
const work=new Map<string,()=>Promise<void>>();
let running=0;
function drain(){
  if(running>=2 || !work.size)return;
  const [k,task]=work.entries().next().value!;
  work.delete(k);
  running++;
  task().catch(()=>{}).finally(()=>{running--;drain()});
}
export function usePosters(entries:(Entry|undefined)[],eager=false){
  useSyncExternalStore(subscribe,snapshot);
  const {cache}=useStore();
  const owner=scope();
  const data=entries.map(e=>{
    if(!e)return;
    const progress=resume(find(cache.list,e)).ep;
    const saved=cached(e);
    const ep=saved?.progress===progress?saved.ep:progress;
    return {e,ep,progress,url:saved?.ep===ep?saved.url:undefined};
  });
  const ids=data.map(d=>d && [d.e.id,d.ep,d.progress].join("/")).join(",");
  useEffect(()=>{
    let live=true;
    for(const d of data){
      if(!d || !d.e.id || d.url)continue;
      const {e,ep,progress}=d;
      if(!eager && progress===1 && e.id!==21 && e.mal!==21)continue;
      const k=key(e);
      work.set(k,async()=>{
        if(!live || scope()!==owner)return;
        const art=await loadArt(e);
        if(live && scope()===owner && cached(e)?.progress!==progress)
          rememberPoster(e,ep,progress,episodeArt(art,ep));
      });
      drain();
    }
    return ()=>{live=false};
  },[ids,owner,eager]);
  return data.map(d=>d?.url);
}
export function CardArt({entry,wide,eager,...props}:Omit<ImageProps,"source">&{entry?:Entry;wide?:boolean;eager?:boolean}){
  const [url]=usePosters([entry],eager);
  const [failed,setFailed]=useState("");
  return <Image {...props} source={url && url!==failed?url:(wide && entry?.hero)||entry?.cover} onError={()=>setFailed(url||"")}/>;
}
