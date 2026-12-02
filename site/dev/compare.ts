import { Cat, GEARS, STYLES } from '@keymew/cat';
const q = new URLSearchParams(location.search);
for (const st of STYLES) {
  const c = document.createElement('div'); c.className = 'c';
  const p = document.createElement('p'); p.textContent = st.id; c.append(p); document.body.append(c);
  const cat = new Cat(c, { style: st.id, labels: false, mouseSide: (q.get('side') as any) ?? 'right' } as any);
  cat.start(); (window as any)['cat_' + st.id] = cat;
  if (q.get('click')) { cat.start(); cat.pointerScene(300, 300); cat.mouseButton('left', true); }
  if (q.get('key')) cat.keyDown('KeyD');
  if (q.get('gear')) cat.setGear(GEARS.find((g) => g.id === q.get('gear'))!);
}
