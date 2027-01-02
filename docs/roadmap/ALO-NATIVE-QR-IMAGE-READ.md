# WT-39: Android QR and barcode image reading

Alo's existing Web Studio offers "Code aus einem Bild lesen", a decoded text
result and an explicit copy action. Android now uses the same pinned
ZXing 0.23.0 library for this action, with the original QR creation and
PNG export unchanged. The native picker reuses the already reviewed, explicit
Android document/photo selection, validates a single image (up to 8 MB,
existing MIME/dimension limits), and returns only a bounded luminance raster
(up to 1024 × 1024). No image URI, metadata, original pixels, automatic link
opening, upload, provider invocation, storage permission or saved result
is introduced.

The native picker never retains the selected bitmap/URI for a scan.
The JS decoder checks every raster byte and has two bounded orientations,
restores the synchronous character decoder, handles UTF-8/Latin-1/ASCII on
Hermes without TextDecoder, and limits the displayed result to 2,000 characters.
The result is private and discarded on close/account change. Copy requires
a separate tap using the existing sensitive Android clipboard action; there
is no automatic copy or send. The offline review APK replaces the image
bridge and contains neither the production scan method nor its native marker.

Local evidence: genuine ZXing QR Unicode (including no TextEncoder/Decoder),
EAN-13 normal and rotated, Data Matrix, Aztec, malformed/oversize data,
no-code images, explicit synthetic picker, stale account and actual NativeQr
component read/copy/discard/no-bridge controls. Updated production and offline
package guards retain all earlier checks. Real Android system picker and
photo quality testing remain separate; no claim of complete WT-39 parity.
