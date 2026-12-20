# 01: Khởi tạo dự án & Isometric Engine 48×48 với 4 Biome Việt Nam

**What to build:** Khởi tạo ứng dụng web chơi được trên trình duyệt (Vite + React + TypeScript + Tailwind CSS + Zustand + Vitest), có màn hình Chọn Bản Đồ hiển thị 4 **Biome** Việt Nam (Làng Quê Bắc Bộ, Miền Tây Sông Nước, Đô Thị Ven Sông, Thành Phố Biển Miền Trung). Khi chọn một **Region**, người chơi vào bản đồ lưới 48×48 có 4 mức **Elevation** (`0` nước sâu, `1` đất thấp, `2` đồng bằng, `3` đồi cao), ngân sách khởi đầu `12.000 VNĐ`, có thể pan (chuột phải/giữa kéo, WASD/mũi tên) và zoom theo vị trí con trỏ chuột mượt mà ở 60 FPS cùng nút quay lại màn hình Chọn Bản Đồ.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Dự án chạy được dev server, build production không lỗi TypeScript và chạy `vitest` pass.
- [x] Module toán tọa độ `IsoProjection` chuyển đổi chính xác hai chiều `gridToScreen ↔ screenToGrid` có xét `Elevation`, pan offset và zoom factor (có unit test).
- [x] Bộ sinh địa hình tạo đúng 48×48 **Tiles** với hình thái riêng biệt cho cả 4 **Biome** và khởi tạo `12.000 VNĐ` (có unit test).
- [x] Canvas renderer vẽ depth-sorting theo `x + y`, phân biệt trực quan mặt nước và 4 mức **Elevation**, có viewport culling và hỗ trợ pan/zoom theo con trỏ.
- [x] Màn hình Chọn Bản Đồ cho phép tạo và mở thử bất kỳ **Biome** nào trong 4 mẫu.
