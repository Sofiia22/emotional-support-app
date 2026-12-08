import { useEffect } from 'react';
import { Platform } from 'react-native';
export function OfflineReader(){
 useEffect(()=>{if(Platform.OS!=='web'||__DEV__||typeof navigator==='undefined'||!('serviceWorker' in navigator))return;void navigator.serviceWorker.register('/reader-sw.js',{scope:'/'}).catch(()=>{/* Reading and local notes still work online if this host disallows service workers. */});},[]);
 return null;
}
