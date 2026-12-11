// Contraste WCAG 2.2 (texto normal AA >= 4.5:1, texto grande >= 3:1). Verificado en tests/palette.test.mjs.
// Paleta v2: el verde del logo (brand) es el color principal de encabezado, botones y selección.
// brand (#0F6E56): blanco 6.20:1 y brandSoft (#CFE9DE) 4.83:1 sobre brand; brand como texto 5.59:1 sobre background, 5.25:1 sobre soft.
// muted (#46594F): 7.49:1 sobre paper, 6.75:1 sobre background, 6.34:1 sobre soft, 7.10:1 sobre input.
// amberText (#7A5C1E) sobre amber (#FBF0D6): 5.49:1.
// error (#9A4137) sobre paper: 6.59:1, sobre errorBg (#FBECEB): 5.75:1.
export const colors = {
  background: '#EDF5F0', paper: '#FFFFFF', ink: '#183D32', muted: '#46594F',
  line: '#CFE2D7', accent: '#D6F175', soft: '#DFF0E7', input: '#F5FAF7',
  brand: '#0F6E56', brandSoft: '#CFE9DE',
  // Controles de vista: azul grisáceo, separado del verde de las acciones principales.
  utility: '#405F78', utilitySoft: '#EAF0F5',
  amber: '#FBF0D6', amberText: '#7A5C1E', error: '#9A4137', errorBg: '#FBECEB',
};
