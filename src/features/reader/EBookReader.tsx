import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, SoftButton } from '@/components/ui';
import { useRouter, type Href } from 'expo-router';
import { ReaderSurface } from './ReaderSurface';
import { readerDocument } from './readerDocument';
import { useReader } from './ReaderProvider';
import { highlightColors, newReaderRecord, pointAnchor, validateAnchor, validPoint, firstPoint, type EBook, type ReaderRecord, type TextPoint, type TextAnchor, type HighlightColor } from './readerModel';
type ReaderProps = {book:EBook;onClose:()=>void;recordId?:string};
export function EBookReader(props:ReaderProps) {
  const reader=useReader();
  if(reader.status==='loading'||reader.status==='load-error')return <Modal visible onRequestClose={props.onClose}><SafeAreaView style={styles.loading}><AppText>{reader.status==='loading'?'Завантаження записів…':'Не вдалося завантажити записи. Вони не будуть перезаписані.'}</AppText><SoftButton title="Повторити" onPress={reader.retry}/><SoftButton title="Назад" onPress={props.onClose}/></SafeAreaView></Modal>;
  return <LoadedReader {...props}/>;
}
function LoadedReader({book,onClose,recordId}:ReaderProps) {
  const reader=useReader(),router=useRouter();
  const [editing,setEditing]=useState<string|null>(null),[closeError,setCloseError]=useState(false);
  const [initial]=useState(()=>({book,records:reader.data.records.filter(r=>r.bookId===book.id),preferences:reader.data.preferences,point:reader.data.records.find(r=>r.id===recordId)?.anchor.start??reader.data.positions[book.id]?.point}));
  const html=useMemo(()=>readerDocument(initial),[initial]);
  const records=reader.data.records.filter(r=>r.bookId===book.id);
  const [bridgeReady,setBridgeReady]=useState(0);
  const sync=JSON.stringify({records,revision:bridgeReady});
  const close=async()=>{try{await reader.flush();onClose();return true;}catch{setCloseError(true);return false;}};
  const receive=(raw:string)=>{try{
    const message=JSON.parse(raw);if(message.bookId!==book.id||typeof message.payload!=='object')return;
    const p=message.payload??{},type=message.type;
    const anchor:TextAnchor|undefined=p.anchor??(validPoint(p.point)?pointAnchor(p.point):undefined);
    if(type==='close')void close();
    if(type==='notes'){void close().then(ok=>{if(ok)router.push('/reading-notes' as Href);});}
    if(type==='position'&&validPoint(p.point)&&validateAnchor(book,pointAnchor(p.point))&&Number.isFinite(p.percent)&&p.percent>=0&&p.percent<=100&&Number.isInteger(p.page)&&Number.isInteger(p.pages)&&p.page>=1&&p.pages>=p.page)reader.position(book.id,p);
    if(type==='preferences'&&Number.isInteger(p.fontSize)&&p.fontSize>=14&&p.fontSize<=32&&['light','sepia','dark'].includes(p.theme)&&typeof p.controlsHidden==='boolean')reader.preferences({fontSize:p.fontSize,theme:p.theme,controlsHidden:p.controlsHidden,...([1.5,1.6,1.65].includes(p.lineHeight)?{lineHeight:p.lineHeight}:{})});
    if(type==='edit'&&records.some(r=>r.id===p.id))setEditing(p.id);
    if(type==='remove'&&records.some(r=>r.id===p.id)){const r=records.find(r=>r.id===p.id)!;if(r.note)reader.update(r.id,{kind:'note'});else reader.remove(r.id);}
    if(type==='ready')setBridgeReady(n=>n+1);
    if(type==='highlight'&&anchor&&validateAnchor(book,anchor)&&Object.hasOwn(highlightColors,p.color)){
      if(records.some(r=>r.id===p.id))reader.update(p.id,{color:p.color as HighlightColor,kind:'highlight'});else reader.add(newReaderRecord(book,'highlight',anchor,p.color));
    }
    if(type==='bookmark'&&anchor&&validateAnchor(book,anchor)){const old=records.find(r=>r.kind==='bookmark'&&r.anchor.start.blockId===anchor.start.blockId&&r.anchor.start.offset===anchor.start.offset);if(old)reader.remove(old.id);else reader.add(newReaderRecord(book,'bookmark',anchor));}
    if(type==='note'&&anchor&&validateAnchor(book,anchor)){
      if(records.some(r=>r.id===p.id))setEditing(p.id);else {const record=newReaderRecord(book,'note',anchor);reader.add(record);setEditing(record.id);}
    }
  }catch{/* Ignore invalid messages from an untrusted document. */}};

  return <Modal visible animationType="fade" onRequestClose={()=>void close()}><SafeAreaView style={[styles.screen,{backgroundColor:reader.data.preferences.theme==='dark'?'#252c29':reader.data.preferences.theme==='light'?'#FAF8F2':'#F3EBDC'}]}><StatusBar style={reader.data.preferences.theme==='dark'?'light':'dark'}/>
    {(reader.status==='error'||closeError)&&<View style={styles.error}><AppText>Не вдалося зберегти записи. Залишайте книгу відкритою та спробуйте ще раз.</AppText><SoftButton title="Повторити збереження" onPress={()=>{setCloseError(false);reader.retry();}}/></View>}
    <ReaderSurface html={html} sync={sync} onMessage={receive}/>
    {editing&&<NoteEditor id={editing} onClose={()=>setEditing(null)}/>}
  </SafeAreaView></Modal>;
}
export function NoteEditor({id,onClose}:{id:string;onClose:()=>void}){
  const reader=useReader(),record=reader.data.records.find(r=>r.id===id);
  const input=useRef<TextInput>(null);
  const [shown,setShown]=useState(false);
  useEffect(()=>{if(!shown)return;const frame=requestAnimationFrame(()=>input.current?.focus());return()=>cancelAnimationFrame(frame);},[shown]);
  if(!record)return null;
  return <Modal visible transparent animationType="slide" onShow={()=>setShown(true)} onRequestClose={onClose}><KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={styles.overlay}><View style={styles.editor}><ScrollView keyboardShouldPersistTaps="handled"><AppText variant="h2">Особиста нотатка</AppText>{!!record.quote&&<AppText style={styles.quote}>{record.quote}</AppText>}<TextInput ref={input} editable={shown} accessibilityLabel="Текст нотатки" multiline value={record.note} onChangeText={note=>reader.update(id,{note})} placeholder="Запишіть свої думки…" style={styles.input}/><AppText>{reader.status==='saving'?'Збереження…':reader.status==='error'?'Помилка збереження': 'Збережено на пристрої'}</AppText>{reader.status==='error'&&<SoftButton title="Повторити" onPress={reader.retry}/>}<SoftButton title="Готово" onPress={onClose}/><Pressable accessibilityRole="button" onPress={()=>{if(record.kind==='highlight')reader.update(id,{note:''});else reader.remove(id);onClose();}}><AppText style={styles.delete}>Видалити нотатку</AppText></Pressable></ScrollView></View></KeyboardAvoidingView></Modal>;
}
export function createStandaloneNote(book:EBook,point?:TextPoint):ReaderRecord{return newReaderRecord(book,'note',pointAnchor(point??firstPoint(book)));}
const styles=StyleSheet.create({screen:{flex:1,backgroundColor:'#f6efdf'},loading:{padding:30,gap:12},error:{padding:12,backgroundColor:'#f8dfd4'},overlay:{flex:1,backgroundColor:'#0006',justifyContent:'center',padding:20},editor:{backgroundColor:'#fbf7ec',padding:24,borderRadius:22,maxHeight:'85%',width:'100%',maxWidth:640,alignSelf:'center'},quote:{fontStyle:'italic',marginVertical:14},input:{minHeight:160,borderWidth:1,borderColor:'#c6cbb9',borderRadius:12,padding:16,textAlignVertical:'top',fontSize:17,color:'#374539',marginBottom:12},delete:{paddingVertical:18,color:'#985956'}});
