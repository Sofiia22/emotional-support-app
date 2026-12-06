import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { AppScaffold } from '@/components/layout/AppScaffold';
import { AppText, SoftButton } from '@/components/ui';
import { useRequireUser } from '@/shared/navigation/useRequireUser';
import { useReader } from './ReaderProvider';
import { NoteEditor, createStandaloneNote } from './EBookReader';
import { readingCatalog, workbookBooks } from './readerCatalog';
import { filterReaderRecords, highlightColors, type HighlightColor, type ReaderRecord } from './readerModel';
export function ReadingNotesScreen(){
 const {user}=useRequireUser(),reader=useReader(),router=useRouter();
 const [query,setQuery]=useState(''),[bookId,setBookId]=useState<string|undefined>(),[color,setColor]=useState<HighlightColor|undefined>(),[kind,setKind]=useState<ReaderRecord['kind']|undefined>(),[ascending,setAscending]=useState(false),[edit,setEdit]=useState<string|null>(null),[deleting,setDeleting]=useState<string|null>(null),[chooseBook,setChooseBook]=useState(false);
 if(!user)return null;
 const records=filterReaderRecords(reader.data.records,readingCatalog,{query,bookId,color,kind,ascending});
 const availableBooks=readingCatalog.filter(b=>workbookBooks.includes(b)||reader.data.records.some(r=>r.bookId===b.id));
 const open=(r:ReaderRecord)=>router.push({pathname:'/workbooks',params:{readerBook:r.bookId,readerRecord:r.id}} as Href);
 return <AppScaffold active="library" title="Мої нотатки" subtitle="Важливі слова та власні думки в одному місці">
  <View style={styles.row}><SoftButton title="← До книг" variant="secondary" onPress={()=>router.push('/workbooks' as Href)}/><SoftButton title="＋ Власна нотатка" disabled={reader.status==='loading'||reader.status==='load-error'} onPress={()=>setChooseBook(!chooseBook)}/></View>
  {chooseBook&&<View style={styles.card}><AppText>До якої книги додати нотатку?</AppText>{availableBooks.map(b=><SoftButton key={b.id} title={b.title} variant="secondary" onPress={()=>{const r=createStandaloneNote(b,reader.data.positions[b.id]?.point);reader.add(r);setEdit(r.id);setChooseBook(false);}}/>)}</View>}
  <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Пошук у нотатках і цитатах" placeholder="Пошук у нотатках і цитатах…" style={styles.search}/>
  <View style={styles.row}>{([undefined,'note','highlight','bookmark'] as const).map((v,i)=><Chip key={i} title={['Усі записи','Нотатки','Виділення','Закладки'][i]} active={kind===v} onPress={()=>setKind(v)}/>)}</View>
  <View style={styles.row}><Chip title="Усі книги" active={!bookId} onPress={()=>setBookId(undefined)}/>{availableBooks.map(b=><Chip key={b.id} title={b.number?`Зошит ${b.number}`:b.title} active={bookId===b.id} onPress={()=>setBookId(b.id)}/>)}</View>
  <View style={styles.row}><Chip title="Усі кольори" active={!color} onPress={()=>setColor(undefined)}/>{Object.entries(highlightColors).map(([id,c])=><Pressable key={id} accessibilityRole="button" accessibilityLabel={c.label} onPress={()=>setColor(id as HighlightColor)} style={[styles.color,{backgroundColor:c.fill,borderWidth:color===id?3:0}]}/>)}<Chip title={ascending?'Давніші спочатку':'Новіші спочатку'} active onPress={()=>setAscending(!ascending)}/></View>
  {(reader.status==='error'||reader.status==='load-error')&&<SoftButton title="Помилка збереження / завантаження. Повторити" onPress={reader.retry}/>}
  {records.length===0&&<AppText style={styles.empty}>{reader.status==='loading'?'Завантаження…':'Тут з’являться ваші нотатки, виділені цитати та закладки.'}</AppText>}
  {records.map(r=>{const book=readingCatalog.find(b=>b.id===r.bookId);return <View key={r.id} style={[styles.card,{borderLeftColor:r.color?highlightColors[r.color].fill:book?.color??'#9aa28d'}]}><Pressable accessibilityRole="button" onPress={()=>open(r)}><AppText variant="h2">{book?.title??r.bookId}</AppText><AppText style={styles.meta}>{r.kind==='bookmark'?'Закладка':r.kind==='highlight'?'Виділення':'Нотатка'} · {new Date(r.createdAt).toLocaleDateString('uk-UA')}{r.color?` · ${highlightColors[r.color].label}`:''}</AppText>{!!r.quote&&<AppText style={styles.quote}>{r.quote}</AppText>}{!!r.note&&<AppText style={styles.note}>{r.note}</AppText>}</Pressable><View style={styles.row}><Chip title="Відкрити місце у книзі" onPress={()=>open(r)}/>{r.kind!=='bookmark'&&<Chip title="Редагувати нотатку" onPress={()=>setEdit(r.id)}/>}<Chip title="Видалити" onPress={()=>setDeleting(r.id)}/></View>{deleting===r.id&&<View style={styles.row}><AppText>Видалити цей запис?</AppText><Chip title="Так, видалити" onPress={()=>{reader.remove(r.id);setDeleting(null);}}/><Chip title="Скасувати" onPress={()=>setDeleting(null)}/></View>}</View>;})}
  {edit&&<NoteEditor id={edit} onClose={()=>setEdit(null)}/>}
 </AppScaffold>;
}
function Chip({title,active,onPress}:{title:string;active?:boolean;onPress:()=>void}){return <Pressable accessibilityRole="button" accessibilityState={{selected:!!active}} onPress={onPress} style={[styles.chip,active&&styles.active]}><AppText style={{fontSize:12,color:active?'#fff9ed':'#65715e'}}>{title}</AppText></Pressable>;}
const styles=StyleSheet.create({row:{flexDirection:'row',flexWrap:'wrap',gap:9,marginVertical:8},search:{backgroundColor:'#fffaf0',borderWidth:1,borderColor:'#d6d9ca',borderRadius:18,padding:16,fontSize:16,marginVertical:15,color:'#3b493b'},chip:{padding:10,borderRadius:16,backgroundColor:'#eae9dd'},active:{backgroundColor:'#7e8d75'},color:{width:32,height:32,borderRadius:16,borderColor:'#607052'},card:{backgroundColor:'#fffaf1',padding:22,borderRadius:16,borderLeftWidth:5,gap:12,marginVertical:12},meta:{fontSize:12,color:'#8d887c',marginVertical:8},quote:{fontFamily:'serif',fontStyle:'italic',fontSize:17,lineHeight:27},note:{lineHeight:23,marginVertical:12},empty:{padding:30,color:'#8c897b',textAlign:'center'}});
