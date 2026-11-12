tesseract.js OCR chạy trong trình duyệt (T161 — nạp qua ảnh CK).

Nguồn + phiên bản (tải từ npm registry / tessdata_fast, 12/11):
- tesseract.min.js, worker.min.js: gói npm tesseract.js@5.1.1 (dist/).
- tesseract-core-lstm.wasm.js: gói npm tesseract.js-core@5.1.1 (core LSTM không SIMD, wasm nhúng base64 — không cần tệp .wasm rời).
- eng.traineddata.gz: tesseract-ocr/tessdata_fast eng.traineddata (gzip -9; chỉ ASCII + số, không cần tiếng Việt).
- Giấy phép: Apache-2.0 (xem LICENSE-tesseract.txt cho phần tesseract.js, LICENSE-tesseract-core.txt cho phần core).

Tổng thư mục ~5.9 MB (giới hạn 15 MB). Không dùng CDN: workerPath/corePath/langPath trong rechargephoto.js trỏ vào thư mục này.
