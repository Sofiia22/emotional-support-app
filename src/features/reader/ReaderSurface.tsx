import { useEffect, useRef } from 'react';
import { WebView } from 'react-native-webview';
import type { ReaderSurfaceProps } from './ReaderSurface.types';
export function ReaderSurface({html,sync,onMessage}: ReaderSurfaceProps) {
  const ref=useRef<WebView>(null);
  useEffect(()=>{ref.current?.injectJavaScript(`window.readerSync && window.readerSync(${sync.replace(/</g,'\\u003c')});true;`);},[sync]);
  return <WebView ref={ref} source={{html}} originWhitelist={['about:*']} onShouldStartLoadWithRequest={request=>request.url==='about:blank'} onMessage={event=>onMessage(event.nativeEvent.data)} javaScriptEnabled domStorageEnabled={false} allowFileAccess={false} setSupportMultipleWindows={false} style={{flex:1,backgroundColor:'#f6efdf'}} />;
}
