# 02: HD Vector Sprite Cache, Auto-tiling Đường/Cầu/Đê & Menu Xây dựng phân cấp

**What to build:** Người chơi mở Menu Xây dựng trượt từ trên xuống dạng Breadcrumb (`Tất cả > Danh mục > Công trình`) gồm đầy đủ các nhóm Giao thông, **Zone**, Tiện ích & Chống ngập, Dịch vụ & Công viên, Địa danh Việt Nam. Khi chọn và đặt lên bản đồ, mọi công trình hiển thị bằng procedural HD isometric vector sprites sắc nét được cache trên `OffscreenCanvas` (không dùng ảnh ngoài). **Road** (6 loại) và **Embankment** tự động nối ngã ba/ngã tư/khúc cua/cầu qua nước; **Structure** hỗ trợ footprint `1×1`, `2×2`, `3×3` theo **Anchor Tile**; công cụ **Bulldoze** kéo xóa hàng loạt và hoàn 50% chi phí.

**Blocked by:** 01: Khởi tạo dự án & Isometric Engine 48×48 với 4 Biome Việt Nam

**Status:** ready-for-agent

- [ ] Bộ sprite generator procedural vẽ sẵn và cache `OffscreenCanvas` cho toàn bộ công trình Việt Nam (mái ngói, ban công, cây xanh, bảng hiệu, bóng mềm), không có URL ảnh ngoài.
- [ ] Auto-tiling bitmask hoạt động đúng cho **Road** (ngã ba, ngã tư, khúc cua, đầu cụt, cầu qua nước `Elevation = 0`) và **Embankment** dọc bờ nước (có unit test).
- [ ] Nâng cấp **Drain** (`drainageLevel`) cài đặt được trực tiếp lên ô **Road** mà không chiếm ô đất riêng.
- [ ] Đặt và xóa **Structure** nhiều ô (`2×2`, `3×3`) tuân thủ **Anchor Tile**, chặn va chạm/nước sai quy định và hoàn lại 50% chi phí (có unit test).
- [ ] Thanh Menu Xây dựng Breadcrumb và công cụ **Bulldoze** (kéo xóa nhiều ô) hoạt động mượt mà với hiệu ứng preview xanh/đỏ trước khi đặt.
