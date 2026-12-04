import { useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '@/components/ui';
import type { Point } from './workbookState';

export function DrawingPad({ value, onChange }: { value: Point[][]; onChange: (next: Point[][]) => void }) {
  const [size, setSize] = useState({ width: 1, height: 240 });
  const [stroke, setStroke] = useState<Point[]>([]);
  const current = useRef<Point[]>([]);
  const point = (e: GestureResponderEvent) => ({ x: Math.max(0, Math.min(1, e.nativeEvent.locationX / size.width)), y: Math.max(0, Math.min(1, e.nativeEvent.locationY / size.height)) });
  const finish = () => {
    if (current.current.length) onChange([...value, current.current]);
    current.current = []; setStroke([]);
  };
  return <View style={styles.wrapper}>
    <AppText>Місце для малюнка</AppText>
    <AppText style={styles.help}>Малюй пальцем або мишею. Текстові відповіді можна записати нижче.</AppText>
    <View accessibilityLabel="Полотно для малювання" style={styles.canvas}
      onLayout={e => setSize(e.nativeEvent.layout)}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={e => { current.current = [point(e)]; setStroke(current.current); }}
      onResponderMove={e => { if (current.current.length < 1500) { current.current = [...current.current, point(e)]; setStroke(current.current); } }}
      onResponderRelease={finish} onResponderTerminate={finish}>
      <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        {[...value, stroke].filter(s => s.length).map((s, i) => <Path key={i} d={s.map((p, j) => `${j ? 'L' : 'M'}${p.x * 1000},${p.y * 1000}`).join(' ') + (s.length === 1 ? ` l1,1` : '')} stroke="#71564A" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
      </Svg>
    </View>
    <Pressable accessibilityRole="button" disabled={!value.length} onPress={() => onChange(value.slice(0, -1))} style={styles.undo}><AppText>Скасувати останній штрих</AppText></Pressable>
  </View>;
}
const styles = StyleSheet.create({ wrapper: { gap: 10 }, canvas: { height: 240, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#CDB5A8', overflow: 'hidden' }, help: { fontSize: 12, lineHeight: 18 }, undo: { minHeight: 44, justifyContent: 'center' } });
