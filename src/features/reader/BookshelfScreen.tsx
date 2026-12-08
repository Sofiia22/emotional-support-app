import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Circle, Line } from 'react-native-svg';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { AppScaffold } from '@/components/layout/AppScaffold';
import { AppText, SoftButton } from '@/components/ui';
import { useRequireUser } from '@/shared/navigation/useRequireUser';
import { WorkbooksScreen } from '@/features/workbooks/WorkbooksScreen';
import { EBookReader } from './EBookReader';
import { useReader } from './ReaderProvider';
import { findReadingBook, workbookBooks } from './readerCatalog';
import type { EBook } from './readerModel';
export function BookshelfScreen(){
  const {user}=useRequireUser(),reader=useReader(),router=useRouter();
  const params=useLocalSearchParams<{readerBook?:string;readerRecord?:string}>();
  const [opened,setOpened]=useState<EBook|null>(null),[exercise,setExercise]=useState<string|null>(null);
  useEffect(()=>{if(params.readerBook){const book=findReadingBook(params.readerBook);if(book)setOpened(book);}},[params.readerBook,params.readerRecord]);
  if(!user)return null;
  if(exercise)return <WorkbooksScreen initialBookId={exercise} onBackToBooks={()=>setExercise(null)}/>;
  return <AppScaffold active="library" title="Книжкова полиця" subtitle="Читати, помічати важливе, повертатися до себе">
    <View style={styles.actions}><SoftButton title="← Матеріали" variant="secondary" onPress={()=>router.push('/library' as Href)}/><SoftButton title="Мої нотатки" variant="secondary" onPress={()=>router.push('/reading-notes' as Href)}/></View>
    <AppText style={styles.hint}>Юлія Санько · Проходячи долиною болю</AppText>
    <AppText style={styles.hint}>Ваші позначки та прогрес зберігаються на цьому пристрої й доступні без інтернету після завантаження додатка.</AppText>
    {reader.status==='load-error'&&<SoftButton title="Повторити завантаження особистих записів" onPress={reader.retry}/>}
    <View style={styles.shelf}>{workbookBooks.map(book=>{const position=reader.data.positions[book.id];const percent=Math.round(position?.percent??0);return <View key={book.id} style={styles.item}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Читати ${book.title}`} onPress={()=>setOpened(book)} disabled={reader.status==='loading'||reader.status==='load-error'}><BookCover book={book}/></Pressable>
      <View style={styles.track}><View style={[styles.fill,{width:`${percent}%`,backgroundColor:book.color}]}/></View><AppText style={styles.hint}>{position&&percent===0?'<1':percent}% прочитано</AppText>
      <SoftButton title={position?'Продовжити читання':'Відкрити книгу'} onPress={()=>setOpened(book)} disabled={reader.status==='loading'||reader.status==='load-error'}/>
      <SoftButton title="Інтерактивні вправи" variant="secondary" onPress={()=>setExercise(book.id)}/>
    </View>;})}</View>
    {opened&&<EBookReader key={`${opened.id}:${params.readerRecord??''}`} book={opened} recordId={params.readerRecord} onClose={()=>{setOpened(null);router.setParams({readerBook:undefined,readerRecord:undefined});}}/>}
  </AppScaffold>;
}
export function BookCover({book}:{book:EBook}){
  return <View style={[styles.cover,{backgroundColor:book.color}]}><View style={styles.spine}/><AppText style={styles.series}>{book.subtitle??'PLEKAI · МАТЕРІАЛИ'}</AppText><View style={styles.art}><Svg width="130" height="140" viewBox="0 0 130 140">
    <Path d="M65 130 Q50 85 68 20 M61 102 Q20 94 25 60 Q60 65 61 102 M64 76 Q101 73 108 37 Q72 35 64 76" stroke="#F7EED8" strokeWidth="2" fill="none"/>
    {book.symbol==='flower'&&[0,60,120,180,240,300].map(a=><Circle key={a} cx={65+19*Math.cos(a*Math.PI/180)} cy={28+19*Math.sin(a*Math.PI/180)} r="13" stroke="#F7EED8" fill="none"/>)}
    {book.symbol==='sun'&&<><Circle cx="65" cy="30" r="22" stroke="#F7EED8" fill="none"/>{[0,45,90,135,180,225,270,315].map(a=><Line key={a} x1={65+27*Math.cos(a*Math.PI/180)} y1={30+27*Math.sin(a*Math.PI/180)} x2={65+33*Math.cos(a*Math.PI/180)} y2={30+33*Math.sin(a*Math.PI/180)} stroke="#F7EED8"/>)}</>}
    {book.symbol==='star'&&<Path d="M65 0 L71 22 L94 28 L71 34 L65 58 L59 34 L36 28 L59 22 Z" stroke="#F7EED8" fill="none"/>}
  </Svg></View><AppText style={styles.coverTitle}>{book.title}</AppText><AppText style={styles.author}>{book.author}</AppText><AppText style={styles.number}>{book.number?`ЗОШИТ ${book.number}`:'PLEKAI'}</AppText></View>;
}
const styles=StyleSheet.create({actions:{flexDirection:'row',flexWrap:'wrap',gap:12,marginBottom:18},hint:{color:'#817c6e',fontSize:13,lineHeight:20,marginBottom:12},shelf:{flexDirection:'row',flexWrap:'wrap',gap:26,justifyContent:'center'},item:{width:260,gap:10,marginBottom:22},cover:{minHeight:390,borderRadius:7,padding:24,overflow:'hidden',shadowColor:'#4b4538',shadowOpacity:.22,shadowRadius:14,shadowOffset:{width:5,height:10},elevation:6},spine:{position:'absolute',top:0,bottom:0,left:8,width:4,backgroundColor:'#ffffff30'},series:{fontSize:11,letterSpacing:1,color:'#fff5df',textAlign:'center'},art:{alignItems:'center',marginVertical:15},coverTitle:{fontFamily:'serif',fontSize:25,lineHeight:31,textAlign:'center',color:'#fff9e9'},author:{fontSize:13,color:'#fff5df',textAlign:'center',marginTop:14},number:{fontSize:10,letterSpacing:2,color:'#fff5df',textAlign:'center',marginTop:18},track:{height:4,backgroundColor:'#e8e2d4',borderRadius:4,marginTop:8},fill:{height:4,borderRadius:4}});
