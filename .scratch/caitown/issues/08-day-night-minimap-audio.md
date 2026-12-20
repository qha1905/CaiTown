# 08: Chu kỳ Ngày/Đêm, Minimap tương tác & Âm thanh Procedural

**What to build:** Thành phố có chu kỳ ánh sáng Ngày/Đêm mượt mà (bình minh, ban ngày, hoàng hôn ấm, ban đêm xanh tối với đèn đường và cửa sổ công trình phát sáng), điều khiển qua nút 3 chế độ (Tự động / Luôn ngày / Luôn đêm) ở góc trên phải. Góc dưới phải tích hợp Minimap thời gian thực vẽ địa hình, **Road**, **Structure**, vùng ngập và khung viewport camera hỗ trợ bấm/kéo để di chuyển camera tức thì. Âm thanh dùng Web Audio API procedural (tiếng đặt công trình, phá dỡ, mưa rơi nhẹ, sấm chớp, lên cấp) có công tắc bật/tắt trong Cài đặt.

**Blocked by:** 05: Thời tiết nhiệt đới, Chống ngập 3 lớp & Hư hại bão nhẹ

**Status:** ready-for-agent

- [x] Chế độ Ngày/Đêm chuyển đổi mượt qua 3 trạng thái (Tự động / Luôn ngày / Luôn đêm); ban đêm có hiệu ứng đèn đường và cửa sổ phát sáng trên công trình.
- [x] Minimap thời gian thực phản ánh chính xác bản đồ hiện tại, hiển thị khung camera và cho phép bấm/kéo để di chuyển camera tới đúng vị trí.
- [x] Web Audio API procedural phát hiệu ứng âm thanh cho thao tác đặt/xóa, mưa/sấm chớp và lên cấp mà không cần file audio ngoài, tuân theo nút bật/tắt âm thanh trong Cài đặt.
