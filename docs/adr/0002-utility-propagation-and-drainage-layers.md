# Lan truyền Điện/Nước tự động và mô hình chống ngập 3 lớp

Thay vì bắt người chơi kéo từng ô dây điện và đường ống nước ngầm, Điện và Nước lan truyền tự động theo bán kính nguồn phát và dẫn dọc mạng lưới `Road`/công trình liền kề. Riêng chống ngập tách thành 3 lớp: `Drain` là thuộc tính nâng cấp (`drainageLevel`) nằm trực tiếp trên ô `Road`, `Embankment` là lớp auto-tile đặt dọc bờ nước, còn trạm bơm chống ngập và hồ điều hòa là `Structure` độc lập có bán kính phục vụ.

## Considered Options

- **Lớp hạ tầng ngầm thủ công (dây điện / ống nước / cống riêng biệt):** Chiều sâu mô phỏng cao hơn nhưng tăng mạnh thao tác lặp lại và đòi hỏi thêm chế độ xem ngầm riêng, dễ gây rối trên trình duyệt web.
- **Lan truyền tự động + `Drain` gắn trên `Road`:** Giữ nguyên chiều sâu chiến lược (bố trí nguồn, nối đường, nâng cấp cống đúng điểm ngập) nhưng thao tác gọn gàng và dễ đọc trực quan trên Heatmap.
