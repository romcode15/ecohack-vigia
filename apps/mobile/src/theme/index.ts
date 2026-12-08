// Contraste WCAG 2.1 (texto normal, AA = 4.5:1).
// muted se oscurecio de #66786F a #4A5E55: el valor anterior daba 4.69:1 sobre paper,
// pero 4.29:1 sobre background y 4.02:1 sobre soft (texto de Segmented), por debajo de AA.
// #4A5E55 da 6.95:1 sobre paper, 6.36:1 sobre background y 5.96:1 sobre soft.
// amberText sobre amber da 5.49:1.
export const colors = {
  background: '#F3F6EF', paper: '#FFFFFF', ink: '#183D32', muted: '#4A5E55',
  line: '#DCE5DB', accent: '#D6F175', soft: '#E8F0E4',
  amber: '#FBF0D6', amberText: '#7A5C1E', error: '#9A4137',
};
