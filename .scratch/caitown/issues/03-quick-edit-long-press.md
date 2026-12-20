# 03: Quick Edit Mode (Nhấn giữ 450ms để Di chuyển & Xóa)

**What to build:** Người chơi có thể nhấn giữ chuột trái (~450ms) vào bất kỳ **Tile** đã xây nào trên bản đồ để thấy vòng tròn tiến trình (radial progress ring) quanh con trỏ, kích hoạt **Quick Edit Mode**: nếu tiếp tục kéo đối với **Structure** đặt tay thì hiện preview xanh/đỏ và di dời sang vị trí mới (phí 10% giá xây); nếu thả tại chỗ thì hiện menu nổi gồm nút Di chuyển và Xóa (hoàn 50%). **Road**, **Embankment**, **Drain** chỉ mở tùy chọn Xóa; **Zone** đã mọc nhà chỉ mở Phá dỡ về ô trống/zone trống. Phím `Esc` hủy chế độ ngay lập tức.

**Blocked by:** 02: HD Vector Sprite Cache, Auto-tiling Đường/Cầu/Đê & Menu Xây dựng phân cấp

**Status:** ready-for-agent

- [ ] Simulation API enforcing quy tắc **Quick Edit Mode**: di chuyển `Structure` đặt tay tốn 10%, xóa hoàn 50%, cấm di chuyển `Road`/`Embankment`/`Drain`/nhà `Zone` (có unit test).
- [ ] Giữ chuột trái ~450ms (và touch cơ bản 1 ngón) hiển thị radial progress ring quanh con trỏ và hiệu ứng nhấc công trình khi kích hoạt.
- [ ] Kéo thả **Structure** đặt tay hiển thị vùng preview xanh (hợp lệ) / đỏ (bị cản) đúng footprint multi-tile và cập nhật **Anchor Tile** khi thả.
- [ ] Thả tại chỗ sau khi kích hoạt hiện menu nổi Di chuyển / Xóa theo đúng loại đối tượng; nhấn `Esc` hoặc bấm ra ngoài để hủy an toàn.
