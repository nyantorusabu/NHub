// Embedded, credited game-use recording descriptor. No song or
// cover image is tracked in Git. Package tooling verifies local licensed bytes.
const entries=[
 {title:'シャイニングスター',asset:'67995dbfb69181574ff3219b5dbc8d29.mp3',slot:'shining-star',
  size:521143,
  sha:'065b942569596ee03fe02d1bc133457fb973dd8111e82c8afd7dec5defe4e537'}
];
export const previewRecordingFor=asset=>entries.find(x=>x.asset===asset);
export const previewRecordingAt=()=>'/game-sfx/game-media.rsb';
