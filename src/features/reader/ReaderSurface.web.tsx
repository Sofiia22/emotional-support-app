import { useEffect, useRef } from 'react';
import type { ReaderSurfaceProps } from './ReaderSurface.types';
export function ReaderSurface({html,sync,onMessage}: ReaderSurfaceProps) {
  const frame=useRef<HTMLIFrameElement>(null), callback=useRef(onMessage);callback.current=onMessage;
  useEffect(()=>{const handler=(e:MessageEvent)=>{if(e.source===frame.current?.contentWindow&&typeof e.data==='string')callback.current(e.data);};window.addEventListener('message',handler);return()=>window.removeEventListener('message',handler);},[]);
  useEffect(()=>{frame.current?.contentWindow?.postMessage(sync,'*');},[sync]);
  return <iframe onLoad={()=>frame.current?.contentWindow?.postMessage(sync,'*')} ref={frame} srcDoc={html} title="Читання книги" sandbox="allow-scripts" style={{border:0,width:'100%',height:'100%',flex:1}} />;
}
