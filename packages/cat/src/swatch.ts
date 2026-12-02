import { CatBrain } from './brain';
import { GEARS, type Coat } from './coats';
import { CatRig } from './rig';
import { styleById, type ArtStyleId } from './styles';

/** A small static portrait of a coat (the cat's head), drawn by the real rig. */
export function coatSwatch(coat: Coat, style: ArtStyleId | string = 'soft'): SVGSVGElement {
  const tmp = document.createElement('div');
  const rig = new CatRig(tmp);
  rig.setStyle(styleById(style));
  rig.setCoat(coat);
  rig.setGear(GEARS[0]!);
  const pose = new CatBrain({ random: () => 0.5 }, 0).update(0);
  pose.lids = { l: 0, r: 0, happy: 0 }; // wide awake for portraits
  rig.render(pose, 0);
  return rig.snapshotHead();
}
