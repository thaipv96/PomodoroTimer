# Pomodoro 1.4.0

Ứng dụng Pomodoro tối giản, ưu tiên chạy ổn định và không phụ thuộc thư viện ngoài.

## Mở ứng dụng

**Cách nhanh nhất:** giải nén ZIP, mở thư mục `pomodoro`, sau đó nhấp đúp `index.html`. Trang này là HTML độc lập, có CSS và JavaScript nhúng sẵn; không cần cài Node.js, npm, React hay Vite.

Một số tính năng của trình duyệt bị giới hạn khi mở bằng `file://`:
- Timer, giao diện, cài đặt, lịch sử, sao lưu và khôi phục chạy trực tiếp.
- Service Worker/PWA và thông báo trình duyệt cần chạy qua HTTPS hoặc `localhost`.
- Âm báo phụ thuộc quyền phát âm thanh của trình duyệt; thao tác bắt đầu timer sẽ tạo tương tác người dùng cần thiết.

## Chạy bằng máy chủ cục bộ (tùy chọn)

Yêu cầu Node.js 20+; không cần tải dependency:

```bash
npm run dev
```

Mở `http://localhost:4173`. Có thể chạy kiểm tra và tạo bản triển khai như sau:

```bash
npm ci
npm run check
npm test
npm run build
npm run preview
```

Bản triển khai nằm trong `dist/`. `npm ci` không tải thư viện ngoài vì dự án không còn dependency runtime/build.

## Tính năng

- Phiên tập trung, nghỉ ngắn và nghỉ dài; tự động chuyển phiên tùy chọn.
- Đồng hồ dựa trên mốc thời gian tuyệt đối, không bị lệch theo số lần gọi `setInterval`.
- Bắt đầu, tạm dừng, tiếp tục, đặt lại, bỏ qua và chuyển chế độ bằng nút hoặc phím tắt. Space chỉ là phím tắt toàn cục khi focus không nằm trên nút/liên kết; phím Space trên nút kích hoạt đúng nút đang focus.
- Chế độ tập trung toàn màn hình chỉ giữ đồng hồ, tên phiên, nút điều khiển và tiến trình chu kỳ; nhấn Esc để thoát.
- Cỡ chữ giao diện mặc định dễ đọc; giao diện đã loại bỏ chú thích/phụ đề không cần thiết. Các nút điều khiển có thứ tự trái sang phải: Đặt lại → Bắt đầu/Tạm dừng/Tiếp tục → Bỏ qua; tiến trình hiển thị đúng cả khi nghỉ dài (ví dụ 4/4).
- Hai chủ đề Sáng và Tối AMOLED (nền đen tuyệt đối), mặc định Sáng; không có chế độ theo hệ thống.
- Font Roboto theo phong cách giao diện Google (Google Sans/Roboto nếu hệ thống đã cài); tải Roboto từ Google Fonts khi có mạng và tự dùng font hệ thống khi ngoại tuyến.
- Thống kê trong ngày, lịch sử phiên; tự nhập lịch sử từ phiên bản React cũ khi chạy qua HTTPS/localhost và trình duyệt hỗ trợ liệt kê IndexedDB.
- Xuất/nhập dữ liệu JSON; dữ liệu được kiểm tra và chuẩn hóa trước khi khôi phục.
- 10 âm báo Web Audio tự tạo, hoạt động ngoại tuyến; chọn riêng âm khi bắt đầu phiên Tập trung và khi bắt đầu phiên Nghỉ (dùng chung cho nghỉ ngắn/nghỉ dài), có nút nghe thử. Không phát âm lại khi tiếp tục phiên đang tạm dừng.
- Tùy chọn Giữ màn hình luôn bật qua Screen Wake Lock API; có hiệu lực khi ứng dụng đang mở và trình duyệt hỗ trợ. Trong lúc timer chạy, ứng dụng vẫn giữ màn hình sáng như các phiên bản trước.
- PWA/offline cache khi được lưu trữ qua HTTPS hoặc localhost; vòng đời Back/Forward Cache được phục hồi để timer tiếp tục cập nhật khi quay lại trang.

## Phím tắt

| Phím | Chức năng |
|---|---|
| Space | Bắt đầu / Tạm dừng |
| R | Đặt lại |
| S | Bỏ qua phiên |
| F | Bật / tắt chế độ tập trung |
| 1 / 2 / 3 | Tập trung / Nghỉ ngắn / Nghỉ dài |
| T | Đổi chủ đề |
| Esc | Thoát cài đặt / chế độ tập trung |

Phím tắt tự động bỏ qua khi con trỏ đang ở ô nhập liệu.

## Kiểm tra trên trình duyệt

Mở `index.html?selftest=1` để chạy bộ tự kiểm tra tích hợp (31 kiểm tra) trong trình duyệt. Kết quả hiện ở cuối trang dưới dạng JSON.

Bộ kiểm thử trình duyệt tự động mở rộng có thể chạy bằng:

```bash
python tests/browser-regression.py
```

Bộ này yêu cầu Python Playwright và Chromium tại `/usr/bin/chromium`; nó kiểm thử các thao tác giao diện, bộ đếm giờ, chu kỳ, âm thanh, thông báo, Wake Lock, sao lưu/khôi phục và giao diện di động. Bộ kiểm thử này là tùy chọn, không phải dependency để chạy ứng dụng.

## Dữ liệu và quyền riêng tư

Cài đặt, trạng thái timer và lịch sử được lưu cục bộ bằng `localStorage`; không có tài khoản, backend, analytics hay API bên thứ ba. Một số trình duyệt giới hạn lưu trữ khi mở qua `file://`; ứng dụng có bộ nhớ tạm để vẫn chạy, nhưng để bảo đảm dữ liệu tồn tại sau khi đóng trình duyệt, hãy chạy `npm run dev` qua `localhost`. Xuất dữ liệu trong Cài đặt → Dữ liệu trước khi xóa dữ liệu trình duyệt.

## Triển khai GitHub Pages

Đẩy thư mục dự án lên nhánh `main`, bật GitHub Pages với nguồn **GitHub Actions** trong phần Settings → Pages. Workflow `deploy.yml` sẽ tạo `dist/` và triển khai.

## Cấu trúc

- `index.html`: toàn bộ giao diện, CSS và logic ứng dụng; mở trực tiếp được.
- `sw.js`, `manifest.webmanifest`, `icons/`: hỗ trợ PWA khi chạy qua HTTPS/localhost.
- `scripts/`: kiểm tra, máy chủ cục bộ và đóng gói tĩnh.
- `tests/`: kiểm tra cấu trúc, cú pháp và tài nguyên dự án bằng Node.js built-in test runner.
