# 09: Lưu trữ đa Region (localStorage + Export/Import JSON) & Hoàn thiện UX

**What to build:** Hoàn thiện quản lý nhiều **Region** độc lập trên `localStorage` (`caitown_region_<id>` và `caitown_regions`): auto-save mỗi 30 giây và mỗi khi rời bản đồ về màn hình Chọn Bản Đồ; hỗ trợ Tạo mới, Đổi tên, Xóa, Export file `.json` và Import file `.json` ngay trên Chọn Bản Đồ & Cài đặt. Thực hiện kiểm tra tổng thể production build, hiệu năng 60 FPS và rà soát toàn bộ trải nghiệm người dùng Tiếng Việt.

**Blocked by:** 06: Phương tiện Việt Nam, Heatmap 6 lớp & Thanh Cố vấn; 07: Hệ thống Lên cấp 5 mốc (Dân số + Kinh tế) & Mở khóa công trình; 08: Chu kỳ Ngày/Đêm, Minimap tương tác & Âm thanh Procedural

**Status:** ready-for-agent

- [ ] Serialize/deserialize JSON bảo toàn toàn bộ trạng thái **Region** (lưới 48×48, công trình multi-tile, `Drain`, `Embankment`, ngân sách, ngày/tháng, cấp độ, thời tiết, cài đặt bão) và xử lý an toàn dữ liệu lỗi khi Import (có unit test).
- [ ] Auto-save mỗi 30s và khi rời **Region**; màn hình Chọn Bản Đồ hỗ trợ đầy đủ Tạo mới, Đổi tên, Xóa, Export JSON và Import JSON.
- [ ] Toàn bộ test Vitest pass và `npm run build` hoàn tất sạch lỗi TypeScript / bundler.
- [ ] Kiểm chứng mượt mà trên trình duyệt: không còn chuỗi UI tiếng Anh lẫn lộn, các nút HUD phản hồi nhạy và bố cục responsive rõ ràng.
