# 04: Mô phỏng RCI, Tiện ích Điện/Nước & Kinh tế hàng tháng

**What to build:** Vòng lặp mô phỏng chạy tách biệt khỏi React UI (1 tháng game = 30s ở `1x`, hỗ trợ Pause / `1x` / `2x` / `3x` và phím `Space`). Điện và Nước lan truyền tự động theo bán kính nguồn phát và dẫn dọc **Road**/công trình liền kề. **Zone** (Dân cư, Thương mại, Sản xuất) tự mọc và nâng cấp 3 cấp kiến trúc Việt Nam khi đủ đường, điện, nước. Cuối mỗi tháng game tính thuế, trừ chi phí bảo trì, cập nhật chỉ số Hạnh phúc dựa trên Dịch vụ (Công an, PCCC, Y tế, Trường học, Công viên, Địa danh). HUD hiển thị đầy đủ dân số, hạnh phúc, 3 cột nhu cầu RCI, ngày/tháng/năm, ngân sách (`+X VNĐ/tháng`) và công cụ Inspect (kính lúp) xem thông tin chi tiết **Tile**.

**Blocked by:** 02: HD Vector Sprite Cache, Auto-tiling Đường/Cầu/Đê & Menu Xây dựng phân cấp

**Status:** ready-for-agent

- [ ] Lan truyền Điện và Nước tự động từ nguồn qua bán kính và mạng lưới **Road**/nhà liền kề (có unit test).
- [ ] **Zone** tự động phát triển & nâng cấp nhà cấp 1→3 khi đáp ứng điều kiện đường/điện/nước và nhu cầu RCI (có unit test).
- [ ] Chu kỳ cuối tháng tính đúng tổng thuế, chi phí duy trì, thay đổi ngân sách và chỉ số Hạnh phúc theo phạm vi Dịch vụ/Công viên/Ô nhiễm (có unit test).
- [ ] HUD góc trên trái, góc dưới trái (thời gian/tốc độ + phím `Space`) và góc dưới phải (ngân sách + thu nhập ròng/tháng) cập nhật mượt không gây giật Canvas.
- [ ] Công cụ Inspect (kính lúp) hiển thị panel thông tin **Tile** gồm **Elevation**, trạng thái điện/nước, dịch vụ, thu nhập và công trình.
