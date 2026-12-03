# Pomodoro 1.4.0 — Báo cáo kiểm thử cuối

**Ngày kiểm thử:** 03/12/2026  
**Trạng thái:** Tất cả kiểm tra tự động trong ma trận dưới đây đều đạt. Không phát hiện lỗi JavaScript không xử lý hoặc lỗi chức năng có thể tái hiện trong các lượt kiểm thử.

## Tóm tắt kết quả

| Nhóm kiểm tra | Kết quả |
|---|---:|
| Kiểm tra cấu trúc, cú pháp và tài nguyên (`npm run check`) | Đạt |
| Unit/project tests và Service Worker tests (`npm test`) | **24/24** |
| Tự kiểm tra bên trong ứng dụng (`?selftest=1`) | **31/31** |
| Chromium browser regression | **98/98** |
| Production build (`npm run build`) | Đạt |
| Dev server và production preview HTTP smoke test | Đạt |
| Đối chiếu `index.html` với `dist/index.html` | Trùng khớp từng byte |
| Uncaught JavaScript errors trong kiểm thử trình duyệt | **0** |

## Phạm vi đã kiểm tra

- Chọn Tập trung, Nghỉ ngắn, Nghỉ dài; bắt đầu, tạm dừng, tiếp tục, đặt lại, bỏ qua; xác nhận và hủy xác nhận.
- Tự động hoàn thành phiên, tự động bắt đầu phiên kế tiếp, đổi chế độ giữa phiên; phân loại đúng phiên Hoàn thành/Đã hủy/Đã bỏ qua.
- Hạn timer vừa hết nhưng vòng `setInterval` chưa xử lý; phiên bị tạm dừng với thời gian còn lại bằng 0; Reset, Skip và đổi chế độ ngay tại thời điểm hết hạn.
- Chu kỳ bốn phiên tập trung: `1/4 → 2/4 → 3/4 → 4/4 → 1/4`; chỉ chọn Nghỉ dài sau phiên tập trung thứ tư.
- Khôi phục trang từ Back/Forward Cache; khôi phục timer theo deadline tuyệt đối; khởi động lại ứng dụng và khôi phục dữ liệu.
- Phím tắt Space/R/S/F/1/2/3/T/Esc; Space trên nút được focus; đóng hộp thoại bằng Esc; giữ và phục hồi focus; Tab/Shift+Tab trong hộp thoại.
- Hai chủ đề Sáng và Tối AMOLED; thay đổi ngôn ngữ; giao diện tập trung; thoát chế độ tập trung; viewport di động rộng 320 px.
- 10 âm báo Tập trung và 10 âm báo Nghỉ; lựa chọn, lưu, nghe thử, phát ở phiên mới, phát ở phiên tự động bắt đầu; không phát lại khi Resume; tắt âm báo.
- Screen Wake Lock: yêu cầu, giải phóng, xin lại khi trang hiện lại, và dự phòng an toàn khi API không được hỗ trợ.
- Thông báo khi được cấp quyền và xử lý khi bị từ chối; lưu trữ khi `localStorage` bị chặn.
- Xuất JSON, nhập bản sao lưu hợp lệ, từ chối dữ liệu hỏng, hủy nhập, xóa lịch sử, khôi phục mặc định.
- Service Worker: cài đặt/cập nhật cache, phân phối tài nguyên và fallback điều hướng; không trả trang HTML cho yêu cầu tài nguyên không tồn tại.

## Kiểm tra máy chủ

Đã chạy cả dev server và production preview trên cổng riêng. Các đường dẫn `/`, `/sw.js`, `/manifest.webmanifest`, `/icons/icon-192.svg` và `/icons/icon-512.svg` trả về HTTP 200 cùng MIME type phù hợp; đường dẫn không tồn tại trả về HTTP 404. `dist/index.html` giống hoàn toàn `index.html`.

## Những lỗi đã phát hiện và sửa trong đợt rà soát này

1. **Race condition tại thời điểm hết giờ:** thao tác Đặt lại/Bỏ qua/đổi chế độ có thể phân loại nhầm phiên vừa hết giờ thành Đã hủy hoặc Đã bỏ qua nếu tick kế tiếp chưa chạy. Đã bổ sung bước đối soát deadline trước khi xử lý hành động.
2. **Phục hồi Back/Forward Cache:** biến vòng đời trang có thể vẫn ở trạng thái đã hủy sau khi trang được khôi phục, khiến vòng cập nhật timer không chạy lại. Đã phục hồi vòng timer và đồng bộ trạng thái ở `pageshow`/khi trang hiện lại.
3. **Xử lý bàn phím và hộp thoại:** phím tắt Space toàn cục có thể tranh với hành vi kích hoạt nút; Esc không phải lúc nào cũng đóng được Cài đặt; focus chưa được quản lý đầy đủ. Đã tôn trọng hành vi native của nút, xử lý Esc, focus trap và phục hồi focus.
4. **Phiên đã hết giờ trong trạng thái tạm dừng:** đã bổ sung kiểm tra riêng trước Reset, Skip và chọn chế độ thủ công.

## Giới hạn và lưu ý môi trường

- Trình duyệt Chromium trong môi trường kiểm thử bị giới hạn điều hướng trực tiếp `file://`/`localhost` và thao tác chuột vật lý. Vì vậy, HTML độc lập được nạp trực tiếp vào trang kiểm thử; sự kiện click được phát trên phần tử DOM qua `element.click()` để chạy các handler thực tế, còn bàn phím sử dụng sự kiện Playwright. Máy chủ dev/preview đã được kiểm tra riêng bằng HTTP.
- Âm thanh, Notification và Wake Lock được kiểm tra bằng mock API trong các bài test tự động. Điều này xác minh logic lựa chọn/gọi API và xử lý lỗi, nhưng không thay thế việc nghe âm thanh qua loa thật hay xác minh màn hình của một mẫu điện thoại cụ thể có luôn sáng hay không.
- Quyền Notification, Screen Wake Lock và PWA/Service Worker phụ thuộc hỗ trợ của trình duyệt và thường yêu cầu HTTPS hoặc `localhost`. Khi mở `index.html` bằng `file://`, các tính năng lõi vẫn dùng được nhưng các API bị trình duyệt giới hạn có thể không hoạt động.
- Không thể chứng minh tuyệt đối rằng phần mềm không có lỗi trong mọi thiết bị, hệ điều hành và phiên bản trình duyệt. Kết luận của báo cáo là không còn lỗi đã biết/có thể tái hiện trong ma trận kiểm thử nêu trên.

## Lệnh tái kiểm thử

```bash
npm ci
npm run check
npm test
npm run build
python tests/browser-regression.py
```

Mở `index.html?selftest=1` để chạy 31 bài tự kiểm tra tích hợp trong chính ứng dụng.
