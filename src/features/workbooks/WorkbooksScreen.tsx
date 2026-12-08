import { useState } from 'react';
import { useRouter, type Href } from 'expo-router';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Line, Polygon, Text as SvgText } from 'react-native-svg';
import { AppScaffold } from '@/components/layout/AppScaffold';
import { AppText, SoftButton } from '@/components/ui';
import { useRequireUser } from '@/shared/navigation/useRequireUser';
import { useApp } from '@/shared/state/AppProvider';
import { DrawingPad } from './DrawingPad';
import { allWorkbookSteps, workbooks, type Workbook, type WorkbookGroup, type WorkbookPage, type WorkbookStep } from './workbookContent';
import { emptyEntry } from './workbookState';
import { getReadingBlocks, getResumePageIndex } from './workbookPresentation';
import { useWorkbooks } from './WorkbooksProvider';

type Selection = { book: Workbook; group: WorkbookGroup; step: WorkbookStep };
const wheelLabels = ['Тіло і здоров’я', 'Сон і відпочинок', 'Близькі люди', 'Друзі й спілкування', 'Праця, справа, навчання', 'Дім і побут', 'Віра і стосунки з Богом', 'Радість і те, що мене наповнює'];

export function WorkbooksScreen({ initialBookId, onBackToBooks }: { initialBookId?: string; onBackToBooks?: () => void } = {}) {
  const { user, isReady } = useRequireUser();
  const { language } = useApp();
  const router = useRouter();
  const { data, status, retry, resume } = useWorkbooks();
  const [book, setBook] = useState<Workbook | null>(() => workbooks.find(b => b.id === initialBookId) ?? null);
  const [group, setGroup] = useState<WorkbookGroup | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [reading, setReading] = useState<'intro' | 'closing' | null>(null);
  if (!isReady || !user) return null;
  const blocked = status === 'loading' || status === 'load-error';
  const openStep = (selection: Selection) => { resume(selection.step.id); setSelected(selection); };
  const openLast = () => {
    for (const b of workbooks) for (const g of b.groups) {
      const step = g.steps.find(s => s.id === data.lastStepId);
      if (step) { setBook(b); setGroup(g); openStep({ book: b, group: g, step }); return; }
    }
  };
  const count = (steps: WorkbookStep[]) => steps.filter(s => data.entries[s.id]?.completed).length;
  return <AppScaffold active="library" title="Робочі зошити" subtitle="Проходячи долиною болю · Юлія Санько">
    <>{onBackToBooks && <SoftButton title="← До книжкової полиці" variant="secondary" onPress={onBackToBooks} />}</>
    <SoftButton title={book ? '← Усі зошити' : '← Бібліотека'} variant="secondary" onPress={() => { if (book) { setBook(null); setGroup(null); setReading(null); } else router.push('/library' as Href); }} />
    <AppText style={styles.notice}>Відповіді й малюнки зберігаються на цьому пристрої. Після видалення додатка вони можуть бути втрачені. У налаштуваннях можна експортувати свої записи.</AppText>
    {language !== 'uk' && <AppText style={styles.notice}>Зошити доступні українською мовою оригіналу.</AppText>}
    <SaveStatus />
    {status === 'load-error' && <SoftButton title="Спробувати завантажити ще раз" onPress={retry} />}
    {!blocked && <View style={styles.list}>
      {!book ? <>
        {data.lastStepId && allWorkbookSteps.some(s => s.id === data.lastStepId) && <SoftButton title="Продовжити з останнього кроку" onPress={openLast} />}
        {workbooks.map(b => {
          const steps = b.groups.flatMap(g => g.steps);
          return <Card key={b.id} title={`Зошит ${b.number}. ${b.title}`} detail={`${count(steps)} із ${steps.length} кроків завершено · 8 тем`} onPress={() => { setBook(b); setGroup(null); }} />;
        })}
      </> : <>
        <AppText variant="h2">{book.title}</AppText>
        <View style={styles.list}>
          <SoftButton title={reading === 'intro' ? 'Згорнути вступ' : 'Слово авторки та як працювати із зошитом'} variant="secondary" onPress={() => { setReading(reading === 'intro' ? null : 'intro'); setGroup(null); }} />
          <SoftButton title={reading === 'closing' ? 'Згорнути завершення' : 'Завершення та джерела'} variant="secondary" onPress={() => { setReading(reading === 'closing' ? null : 'closing'); setGroup(null); }} />
        </View>
        {reading ? <PageReader key={`${book.id}-${reading}`} pages={book[reading]} /> : !group ? book.groups.map(g => <Card key={g.id} title={g.title} detail={`${count(g.steps)} із ${g.steps.length} кроків завершено`} onPress={() => setGroup(g)} />) : <>
          <SoftButton title="← Усі теми" variant="secondary" onPress={() => setGroup(null)} />
          <AppText variant="h2">{group.title}</AppText>
          <PageReader key={group.id} pages={group.intro} />
          {group.steps.map(step => <Card key={step.id} title={`Крок ${step.number}. ${step.title}`} detail={data.entries[step.id]?.completed ? '✓ Завершено · можна повернутися' : data.entries[step.id] ? 'Продовжити' : 'Відкрити завдання'} onPress={() => openStep({ book, group, step })} />)}
        </>}
      </>}
    </View>}
    {selected && <StepEditor key={selected.step.id} selection={selected} onClose={() => setSelected(null)} />}
  </AppScaffold>;
}

function Card({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" style={styles.card} onPress={onPress}><AppText style={styles.cardTitle}>{title}</AppText><AppText style={styles.detail}>{detail}</AppText></Pressable>;
}
function PageReader({ pages }: { pages: WorkbookPage[] }) {
  const [index, setIndex] = useState(0);
  const page = pages[Math.min(index, pages.length - 1)];
  if (!page) return <AppText>Немає додаткового тексту.</AppText>;
  return <View style={styles.list}>
    <AppText selectable style={styles.body}>{page.text}</AppText>
    <AppText style={styles.detail}>Сторінка {index + 1} із {pages.length} · PDF: {page.pdfPage}</AppText>
    <View style={styles.row}><SoftButton title="←" disabled={index === 0} variant="secondary" onPress={() => setIndex(i => i - 1)} /><SoftButton title="→" disabled={index >= pages.length - 1} variant="secondary" onPress={() => setIndex(i => i + 1)} /></View>
  </View>;
}
function SaveStatus() {
  const { status, retry } = useWorkbooks();
  return <View style={styles.status}>
    <AppText accessibilityLiveRegion="polite" style={styles.detail}>{({ loading: 'Завантаження записів…', saved: '✓ Записи збережено на пристрої', saving: 'Збереження…', error: 'Не вдалося зберегти. Записи поки що лише в пам’яті додатка.', 'load-error': 'Не вдалося прочитати збережені записи. Редагування призупинено, щоб не перезаписати їх.' })[status]}</AppText>
    {status === 'error' && <SoftButton title="Повторити збереження" variant="secondary" onPress={retry} />}
  </View>;
}
function Answer({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return <View style={styles.list}><AppText>{label}</AppText><TextInput accessibilityLabel={label} multiline textAlignVertical="top" style={styles.input} value={value} onChangeText={onChange} placeholder="Можна писати у власному темпі…" placeholderTextColor="#9B8277" /></View>;
}
function Rating({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <View style={styles.list}><AppText>{label}</AppText><View style={styles.ratings}>{Array.from({ length: 10 }, (_, i) => String(i + 1)).map(v => <Pressable key={v} accessibilityRole="radio" accessibilityLabel={`${label}: ${v}`} accessibilityState={{ selected: value === v }} onPress={() => onChange(value === v ? '' : v)} style={[styles.rating, value === v && styles.active]}><AppText style={value === v ? styles.white : undefined}>{v}</AppText></Pressable>)}</View></View>;
}
function LifeWheel({ answers, change }: { answers: Record<string, string>; change: (key: string, value: string) => void }) {
  const coordinate = (index: number, radius: number) => `${150 + Math.sin(index * Math.PI / 4) * radius},${150 - Math.cos(index * Math.PI / 4) * radius}`;
  return <View style={styles.list}>
    <AppText variant="h2">Колесо мого життя</AppText>
    <Svg width="100%" height={260} viewBox="0 0 300 300" accessibilityLabel="Колесо життя за твоїми оцінками">
      {[2, 4, 6, 8, 10].map(r => <Polygon key={r} points={wheelLabels.map((_, i) => coordinate(i, r * 12)).join(' ')} fill="none" stroke="#D6C5B8" />)}
      {wheelLabels.map((_, i) => { const [x, y] = coordinate(i, 120).split(',').map(Number); return <Line key={i} x1={150} y1={150} x2={x} y2={y} stroke="#D6C5B8" />; })}
      {wheelLabels.map((_, i) => { const [x, y] = coordinate(i, 139).split(',').map(Number); return <SvgText key={`label-${i}`} x={x} y={y + 4} textAnchor="middle" fontSize={14} fill="#71564A">{i + 1}</SvgText>; })}
      <Polygon points={wheelLabels.map((_, i) => coordinate(i, Number(answers[`wheel-${i}`] || 0) * 12)).join(' ')} fill="rgba(132,99,86,0.25)" stroke="#846356" strokeWidth={2} />
    </Svg>
    {wheelLabels.map((label, i) => <Rating key={label} label={`${i + 1}. ${label}`} value={answers[`wheel-${i}`] || ''} onChange={v => change(`wheel-${i}`, v)} />)}
  </View>;
}
function StepEditor({ selection: { book, group, step }, onClose }: { selection: Selection; onClose: () => void }) {
  const { data, update, exportData } = useWorkbooks();
  const entry = data.entries[step.id] ?? emptyEntry();
  const [pageIndex, setPageIndex] = useState(() => getResumePageIndex(step.pages, entry.pageId));
  const [showDrawing, setShowDrawing] = useState(entry.drawing.length > 0);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState('');
  const page = step.pages[pageIndex];
  const change = (key: string, value: string) => update(step.id, current => ({ answers: { ...current.answers, [key]: value } }));
  const changePage = (index: number) => { update(step.id, { pageId: step.pages[index].id }); setPageIndex(index); };
  const close = async (complete = false) => {
    if (closing) return;
    setClosing(true);
    setCloseError('');
    if (complete) update(step.id, { completed: true });
    try { await exportData(); onClose(); }
    catch {
      const message = 'Натисни «Повторити збереження» і спробуй закрити завдання ще раз.';
      setCloseError(message);
      if (Platform.OS !== 'web') Alert.alert('Записи ще не збережено', message);
    }
    finally { setClosing(false); }
  };
  return <Modal animationType="slide" onRequestClose={() => { void close(); }}>
    <SafeAreaView style={styles.editor}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.editorHeader}><AppText style={styles.headerTitle}>{group.title} · Крок {step.number}</AppText><Pressable accessibilityRole="button" disabled={closing} onPress={() => { void close(); }} style={styles.close}><AppText>Закрити</AppText></Pressable></View>
        <SaveStatus />
        {closeError ? <AppText accessibilityRole="alert" style={styles.notice}>{closeError}</AppText> : null}
        <ScrollView key={pageIndex} contentContainerStyle={styles.editorContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <AppText variant="h2">{step.title}</AppText>
          {pageIndex === 0 && book.number === 1 && <Rating label="Як я почуваюся зараз (1–10 за шкалою зошита)" value={entry.answers.before || ''} onChange={v => change('before', v)} />}
          {pageIndex === 0 && (book.number === 2 || book.number === 3) && <Answer label="Одне слово про те, що зараз усередині" value={entry.answers.before || ''} onChange={v => change('before', v)} />}
          <AppText style={styles.detail}>Авторський текст · PDF, сторінка {page.pdfPage} · {pageIndex + 1} із {step.pages.length}</AppText>
          <View style={styles.list}>{getReadingBlocks(step.pages, pageIndex).map((block, i) => block.kind === 'text'
            ? <AppText key={`text-${i}`} selectable style={styles.body}>{block.text}</AppText>
            : <Pressable key={`choice-${block.index}`} accessibilityRole="checkbox" accessibilityState={{ checked: entry.choices.includes(block.index) }} onPress={() => update(step.id, current => ({ choices: current.choices.includes(block.index) ? current.choices.filter(v => v !== block.index) : [...current.choices, block.index] }))} style={styles.choice}><AppText>{entry.choices.includes(block.index) ? '☑' : '☐'} {block.text}</AppText></Pressable>)}</View>
          {step.id === 'b4-s1-k1' && pageIndex === 1 && <LifeWheel answers={entry.answers} change={change} />}
          <Answer label="Мої записи до завдань на цій сторінці" value={entry.answers[`page-${page.id}`] || ''} onChange={v => change(`page-${page.id}`, v)} />
          {pageIndex === step.pages.length - 1 && <>
            <AppText variant="h2">Діалог із собою</AppText>
            {step.questions.map((question, i) => <Answer key={i} label={`${i + 1}. ${question}`} value={entry.answers[`question-${i}`] || ''} onChange={v => change(`question-${i}`, v)} />)}
            <SoftButton title={showDrawing ? 'Сховати малюнок' : 'Додати малюнок до практики'} variant="secondary" onPress={() => setShowDrawing(v => !v)} />
            {showDrawing && <DrawingPad value={entry.drawing} onChange={drawing => update(step.id, { drawing })} />}
            {book.number === 1 ? <Rating label="Як я почуваюся після практики (1–10 за шкалою зошита)" value={entry.answers.after || ''} onChange={v => change('after', v)} /> : (book.number === 2 || book.number === 3) ? <Answer label="Одне слово про те, що зараз усередині після практики" value={entry.answers.after || ''} onChange={v => change('after', v)} /> : null}
            <Answer label="Що я хочу сказати собі після цієї роботи" value={entry.answers.reflection || ''} onChange={v => change('reflection', v)} />
            <AppText style={styles.detail}>Не потрібно заповнювати все. Можна зробити паузу й повернутися пізніше.</AppText>
            {entry.completed && <SoftButton title="Позначити як незавершений" variant="secondary" onPress={() => update(step.id, { completed: false })} />}
            <SoftButton disabled={closing} title="Зберегти й завершити крок" onPress={() => { void close(true); }} />
          </>}
          <View style={styles.row}><SoftButton title="← Назад" variant="secondary" disabled={pageIndex === 0} onPress={() => changePage(pageIndex - 1)} /><SoftButton title="Далі →" disabled={pageIndex >= step.pages.length - 1} onPress={() => changePage(pageIndex + 1)} /></View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  flex: { flex: 1 }, editor: { flex: 1, backgroundColor: '#FFF9F4' }, editorHeader: { paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }, headerTitle: { flex: 1, fontSize: 14 }, close: { minHeight: 48, padding: 12, justifyContent: 'center' }, editorContent: { padding: 20, gap: 22, paddingBottom: 60 },
  list: { gap: 14, marginTop: 12 }, notice: { marginTop: 16, fontSize: 12, lineHeight: 19 }, status: { padding: 12, gap: 8 }, card: { borderRadius: 22, padding: 20, backgroundColor: 'rgba(255,255,255,0.85)', borderWidth: 1, borderColor: '#E4D5C9', gap: 8 }, cardTitle: { fontSize: 20, fontWeight: '600', color: '#71564A' }, detail: { fontSize: 12, lineHeight: 19, color: '#806B60' }, body: { fontSize: 17, lineHeight: 27, color: '#71564A' }, input: { minHeight: 125, padding: 16, borderWidth: 1, borderColor: '#CDB5A8', borderRadius: 18, backgroundColor: '#FFFFFF', color: '#71564A', fontSize: 17, lineHeight: 25 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, ratings: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 }, rating: { minWidth: 44, minHeight: 44, borderRadius: 14, backgroundColor: '#F0E5DC', alignItems: 'center', justifyContent: 'center' }, active: { backgroundColor: '#846356' }, white: { color: '#fff' }, choice: { padding: 12, minHeight: 48, borderRadius: 14, backgroundColor: '#F0E5DC' },
});
