import { device } from "./device";
import { scope, read, write } from "./store";
import { direct, https } from "./sources";
import type { Entry } from "./model";
export type Installed = {
  id: string;
  title: string;
  lang: string;
  kind: string;
  pkg?: string;
  version: string;
  script?: string;
  meta?: any;
};
export function engines() {
  return read<Installed[]>(scope() + "-engines", []);
}
export function chosen(kind: string) {
  const id = read<string>(scope() + "-source-" + kind, "");
  const selected = engines().find((s) => uid(s) === id && s.kind === kind);
  if (id && !selected) throw Error("Select an installed extension.");
  return selected;
}
export const uid = (x: Installed) =>
  [x.kind, x.pkg || x.meta?.sourceCodeUrl, x.id].join("/");
export function useSource(x: Installed | undefined, kind: string) {
  write(scope() + "-source-" + kind, x ? uid(x) : "");
  if (kind === "Anime") write(scope() + "-repos-active", "");
}
export async function execute(
  s: Installed,
  op: string,
  input: string,
  title = "",
  ep = 0,
): Promise<any[]> {
  if (s.pkg)
    return device.source(
      s.pkg,
      JSON.stringify({
        id: s.id,
        manga: s.kind === "Manga",
        op,
        input,
        title,
        ep,
        version: s.version,
      }),
    );
  if (!s.script) throw Error("Missing script");
  const body = JSON.stringify({ op, input, source: s.meta });
  const result = await device.script(
    "(async()=>{try{window.queue=[]; const args=" +
      body +
      ";\n" +
      shim +
      "\n" +
      s.script +
      "\n" +
      invoke,
  );
  const data = JSON.parse(result);
  if (!Array.isArray(data)) throw Error("Unsupported source response");
  return data;
}
const shim = `
const pending=new Map();let serial=0;
window.deliver=(id,status,body)=>{pending.get(id)?.({body,statusCode:status,status});pending.delete(id)}
class Client{get(url,headers={}){return new Promise(done=>{const id=++serial;pending.set(id,done);queue.push({id,url,headers})})}}
class MProvider{constructor(){this.source=args.source;this.client=new Client()}}
class SharedPreferences{get(){return null}}
class ElementView{
 constructor(node){this.node=node}
 get text(){return this.node.textContent||''}
 get outerHtml(){return this.node.outerHTML||''}
 get html(){return this.node.innerHTML||''}
 attr(k){return this.node.getAttribute(k)||''}
 select(q){return Array.from(this.node.querySelectorAll(q),e=>new ElementView(e))}
 selectFirst(q){const e=this.node.querySelector(q);return e?new ElementView(e):null}
}
class Document extends ElementView{constructor(html){super(new DOMParser().parseFromString(html,'text/html'))}}
const DomSelector=Document
`;
const invoke = `
const ext=new DefaultExtension()
const value=args.op==='search'?(await ext.search(args.input,1,[])).list:args.op==='detail'?(await ext.getDetail(args.input)).chapters:args.op==='pages'?await ext.getPageList(args.input):await ext.getVideoList(args.input)
window.finished={done:JSON.stringify(value||[])}
}catch(e){window.finished={error:String(e)}}})()
`;

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export async function sourceVideo(
  s: Installed,
  e: Entry,
  ep: number,
  lang: string,
) {
  const list = await execute(s, "search", e.title);
  const match = list.find(
    (x) => normalize(x.name || x.title || "") === normalize(e.title),
  );
  if (!match) throw Error("No exact title match in " + s.title);
  const details = await execute(
    s,
    "detail",
    String(match.link || match.url),
    e.title,
  );
  const row = details.find((x) =>
    Number(x.number) > 0
      ? Number(x.number) === ep
      : Number(
          String(x.name).match(/(?:episode|ep\.?|^)\s*(\d+(?:\.\d+)?)/i)?.[1],
        ) === ep,
  );
  if (!row) throw Error("Episode unavailable from " + s.title);
  const videos = await execute(s, "video", row.url, row.name, ep);
  const rows = videos.map((x) => ({
    ...x,
    url: x.videoUrl || x.url || x.originalUrl,
    title: x.quality || x.videoTitle,
    language: x.language || x.lang,
  }));
  const uri = direct(rows, lang);
  if (!uri) throw Error("No matching HTTPS video for this language");
  const video = rows.find((x) => x.url === uri),
    headers: Record<string, string> = {};
  const ref = video.referer || video.headers?.Referer;
  if (https(ref)) headers.Referer = ref;
  if (video.agent && !/[\r\n]/.test(video.agent))
    headers["User-Agent"] = video.agent;
  return { media: e, ep, uri, headers };
}
