import {test,expect} from 'bun:test'
import {resolve,manifest,direct} from '../src/sources'
const e={id:21,title:'One Piece',cover:''}
const a=manifest('https://example.org/test/manifest.json',{name:'Test',resources:['stream'],idPrefixes:['anilist']})
test('strict Hindi filtering',()=>{
expect(direct([{url:'https://example.org/a',language:'English'}],'hi')).toBeUndefined()
expect(direct([{url:'https://example.org/b',language:'Hindi'}],'hi')).toBe('https://example.org/b')
})
test('reject unsafe and external streams',()=>{
expect(direct([{url:'file:///x'},{url:'https://example.org/a',externalUrl:'a'}],'Auto')).toBeUndefined()
})
test('manual source never falls through',async()=>{
const calls:string[]=[]
await expect(resolve(e,1,'Auto',a,async u=>{calls.push(u);return {streams:[]}})).rejects.toThrow()
expect(calls).toEqual(['https://example.org/test/stream/series/anilist%3A21%3A1.json'])
})
test('English request cannot accept sub',async()=>{
await expect(resolve(e,1,'en',undefined,async()=>({sub:{sources:[{url:'https://example.org/a'}]}}))).rejects.toThrow()
})
