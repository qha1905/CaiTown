# 06: Phương tiện Việt Nam, Heatmap 6 lớp & Thanh Cố vấn

**What to build:** Sinh phương tiện đặc trưng Việt Nam (xe máy chiếm đa số, kèm ô tô, xe buýt, xe tải, xe cứu hỏa, xe cấp cứu) di chuyển theo làn trên đồ thị **Road** liên thông, tự động chậm lại khi trời mưa hoặc qua vùng ngập và cộng `trafficLoad` vào ô đường. Thanh công cụ trái có 6 nút Heatmap (Điện, Nước, Thoát nước/Nguy cơ ngập, Giao thông, Ô nhiễm, Hạnh phúc). Công trình gặp sự cố (thiếu điện/nước, không nối đường, ngập nặng, kẹt xe, hư hại bão) hiện icon `!` nổi và được Thanh Cố vấn Tiếng Việt báo cáo kèm nút "Đi tới vị trí", "Sửa tất cả" (khi có hư hại) và nút đóng.

**Blocked by:** 05: Thời tiết nhiệt đới, Chống ngập 3 lớp & Hư hại bão nhẹ

**Status:** ready-for-agent

- [ ] Xe cộ sinh theo mật độ dân/thương mại (xe máy chiếm đa số), di chuyển đúng làn trên **Road** liên thông và giảm tốc rõ rệt trên ô mưa/ngập.
- [ ] 6 lớp phủ Heatmap tô màu trực quan trên Canvas theo dữ liệu thật của từng **Tile** và bật/tắt gọn gàng từ thanh công cụ trái.
- [ ] Icon cảnh báo `!` nổi trên đầu công trình khi thiếu điện, thiếu nước, ngập nặng, kẹt xe hoặc hư hại bão.
- [ ] Thanh Cố vấn Tiếng Việt đưa ra thông báo đúng ngữ cảnh (bao gồm cảnh báo áp thấp nhiệt đới và ngập cục bộ), bấm "Đi tới vị trí" đưa camera tới đúng ô và nút "Sửa tất cả" hoạt động.
