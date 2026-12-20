# 07: Hệ thống Lên cấp 5 mốc (Dân số + Kinh tế) & Mở khóa công trình

**What to build:** Góc trên phải hiển thị vòng tròn tiến trình Cấp độ & Danh hiệu đô thị (`Cấp 1 Xóm Nhỏ` → `Cấp 2 Làng Quê: 150 dân + 15K VNĐ` → `Cấp 3 Thị Trấn: 500 dân + 50K VNĐ` → `Cấp 4 Thị Xã: 1.500 dân + 150K VNĐ` → `Cấp 5 Thành Phố: 4.000 dân + 400K VNĐ`). Người chơi chỉ lên cấp khi đạt đủ **điều kiện kép** (Dân số VÀ Ngân sách). Các công trình chưa mở khóa trong Menu Xây dựng hiển thị biểu tượng ổ khóa cùng tooltip yêu cầu rõ ràng; bấm vào vòng tròn Cấp độ mở bảng tiến trình chi tiết; khi lên cấp hiện popup chúc mừng liệt kê công trình mới mở khóa.

**Blocked by:** 04: Mô phỏng RCI, Tiện ích Điện/Nước & Kinh tế hàng tháng

**Status:** ready-for-agent

- [ ] Logic tiến trình 5 cấp kiểm tra đúng điều kiện kép Dân số VÀ Ngân sách, trả về chính xác danh sách công trình mở khóa ở từng cấp (có unit test).
- [ ] Vòng tròn Cấp độ góc trên phải hiển thị phần trăm tiến trình và mở modal chi tiết khi bấm vào.
- [ ] Công trình chưa đủ cấp trong Menu Xây dựng hiện biểu tượng ổ khóa, không cho đặt và hiện tooltip yêu cầu mở khóa.
- [ ] Popup chúc mừng xuất hiện khi lên cấp, liệt kê đầy đủ công trình mới vừa mở khóa.
