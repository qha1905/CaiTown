# 05: Thời tiết nhiệt đới, Chống ngập 3 lớp & Hư hại bão nhẹ

**What to build:** Thành phố trải qua chu kỳ thời tiết nhiệt đới (Nắng ráo, Mưa rào/Mưa giông, Bão nhiệt đới) với hiệu ứng hạt mưa chéo, sấm chớp sáng ngắn, gió lay cây, đường ướt tối màu và Widget Thời tiết & Dự báo trên HUD. Mỗi **Tile** cập nhật **Water Accumulation** dựa trên mưa + triều cường + **Elevation** trừ khả năng thoát của **Drain** trên **Road**, **Embankment**, trạm bơm, hồ điều hòa và công viên; vùng ngập hiển thị sóng nước dâng, giảm hiệu suất/thuế. Khi bão lớn (nếu bật trong Cài đặt) xảy ra, một tỷ lệ nhỏ công trình thiếu bảo vệ bị hư hại nhẹ (cờ lê, 50% hiệu suất, không mất công trình) và có thể sửa chữa (15–20% giá xây) từ Inspect hoặc nút "Sửa tất cả".

**Blocked by:** 04: Mô phỏng RCI, Tiện ích Điện/Nước & Kinh tế hàng tháng

**Status:** ready-for-agent

- [ ] Thuật toán **Water Accumulation** tăng khi mưa lớn/triều cường trên vùng thấp bê tông hóa dày và giảm rõ rệt khi có **Drain**, **Embankment**, trạm bơm, hồ điều hòa hoặc công viên (có unit test).
- [ ] Hư hại do bão nhiệt đới chỉ đặt cờ hư hại nhẹ (giảm 50% hiệu suất), cho phép sửa chữa 15–20% chi phí, và bị vô hiệu hóa hoàn toàn khi tắt công tắc bão lớn (có unit test).
- [ ] Canvas hiển thị trực quan mưa chéo, tia chớp, gió rung cây, đường ẩm ướt và sóng nước gợn trên **Tile** bị ngập.
- [ ] Widget Thời tiết & Dự báo ngắn hạn ở góc trên phải hiển thị đúng trạng thái hiện tại và sắp tới; nút Bật/Tắt bão lớn hoạt động trong modal Cài đặt.
