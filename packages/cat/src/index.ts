export { Cat, type CatOptions } from './cat';
export { CatBrain, DEFAULT_BRAIN_OPTIONS, type BrainOptions, type CatState, type Pose } from './brain';
export { CatRig } from './rig';
export {
  COATS, GEARS, PATTERNS, DEFAULT_COAT_ID, DEFAULT_GEAR_ID, coatById, coatName, gearById, sanitizeCoat,
  mix, shade, type Coat, type Gear, type Pattern,
} from './coats';
export {
  KEYS, drawnKeyFor, handFor, isKnownKey, keyCenter, legendFor, defaultLegendSet,
  type Hand, type HandOrThumb, type LegendSet, type Platform,
} from './keys';
export { coatSwatch } from './swatch';
export { STYLES, DEFAULT_STYLE_ID, styleById, styleName, type ArtStyle, type ArtStyleId } from './styles';
export { VIEW } from './geometry';
