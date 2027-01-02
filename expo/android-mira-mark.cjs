// Exact original native MiraMark body and spark (Art.js). Android's tile
// needs a monochrome alpha mask, not the Web/RN gradient.
const body = "M11.8 3.6c6.1 0 8.9 2.6 8.9 8.7s-2.8 8.7-8.9 8.7-8.9-2.6-8.9-8.7 2.8-8.7 8.9-8.7Z";
const spark =
  "M19.4 1.1c.5 2.4 1.4 3.3 3.8 3.8-2.4.5-3.3 1.4-3.8 3.8-.5-2.4-1.4-3.3-3.8-3.8 2.4-.5 3.3-1.4 3.8-3.8Z";
// Clip the even-odd knockout to the actual body so no part of the spark's
// circular gap outside the body can appear as an opaque patch.
const holes =
  "M19.4 0a4.9 4.9 0 1 0 0 9.8a4.9 4.9 0 1 0 0-9.8Z M8.1 10.75a1.15 1.15 0 0 1 2.3 0v2.7a1.15 1.15 0 0 1-2.3 0Z M13.2 10.75a1.15 1.15 0 0 1 2.3 0v2.7a1.15 1.15 0 0 1-2.3 0Z";
function miraMarkPaths() {
  return (
    '<group><clip-path android:pathData="' +
    body +
    '"/><path android:fillColor="#FFFFFF" android:fillType="evenOdd" android:pathData="' +
    body +
    " " +
    holes +
    '"/></group><path android:fillColor="#FFFFFF" android:pathData="' +
    spark +
    '"/>'
  );
}
module.exports = { body, spark, miraMarkPaths };
