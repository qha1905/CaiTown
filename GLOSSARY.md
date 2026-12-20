# CaiTown

Tựa game xây dựng & quản lý thành phố 2D isometric phong cách Việt Nam, nơi người chơi phát triển từ xóm nhỏ nông thôn lên đô thị hiện đại đồng thời ứng phó thời tiết nhiệt đới, mưa bão, triều cường và ngập lụt.

## Language

**Region (Vùng đất)**:
Một bản đồ chơi được đã lưu, tạo từ một trong 4 **Biome** Việt Nam và được quản lý độc lập trong màn hình Chọn Bản Đồ.
_Avoid_: Slot, save file, world

**Biome (Địa hình vùng)**:
Một trong 4 mẫu địa hình và khí hậu (Làng Quê Bắc Bộ, Miền Tây Sông Nước, Đô Thị Ven Sông, Thành Phố Biển Miền Trung) quy định **Elevation**, bố cục sông/biển và xác suất thời tiết ban đầu.
_Avoid_: Map type, theme, template

**Tile (Ô đất)**:
Một ô đơn lẻ trong lưới isometric 48×48 lưu **Elevation**, bề mặt đất, **Road** (tùy chọn), **Zone** hoặc **Structure** (tùy chọn) và **Water Accumulation**.
_Avoid_: Cell, square, block

**Elevation (Độ cao)**:
Mức cao độ rời rạc của một **Tile** (`0` = nước sâu, `1` = đất thấp ven sông/biển dễ ngập triều cường, `2` = đồng bằng, `3` = đồi/đất cao).
_Avoid_: Height, altitude, z-level

**Structure (Công trình)**:
Mọi công trình đặt tay hoặc mọc tự động từ **Zone**, chiếm một **Anchor Tile** với kích thước `(width, height)` (`1×1`, `2×2`, hoặc `3×3`), không bao gồm **Road** và **Embankment**.
_Avoid_: Building, asset, object, entity

**Anchor Tile (Ô neo)**:
**Tile** gốc sở hữu một **Structure** nhiều ô; mọi **Tile** còn lại trong footprint đều tham chiếu về ô này.
_Avoid_: Root tile, origin cell, parent tile

**Zone (Khu quy hoạch)**:
**Tile** được chỉ định chức năng (Dân cư, Thương mại hoặc Sản xuất) để tự động mọc và nâng cấp **Structure** khi nối đường và đủ điện, nước.
_Avoid_: Lot, district, parcel

**Road (Đường xá)**:
Ô giao thông tuyến tính tự động nối ngã ba/ngã tư/khúc cua/cầu qua sông và có thể gắn thêm nâng cấp **Drain**.
_Avoid_: Street, highway, lane

**Drain (Cống thoát nước)**:
Nâng cấp thoát nước ngầm (`drainageLevel`) gắn trực tiếp trên **Tile** có **Road** giúp tăng tốc độ thoát nước khu vực mà không chiếm thêm ô đất riêng.
_Avoid_: Sewer pipe, gutter

**Embankment (Đê bao / Kè chắn sóng)**:
Công trình tự động nối dọc các **Tile** ven nước nhằm ngăn triều cường và nước dâng tràn vào đất liền.
_Avoid_: Wall, fence, dam

**Water Accumulation (Độ tích nước)**:
Chỉ số mực nước ngập theo thời gian thực trên mỗi **Tile**, tăng khi mưa lớn hoặc triều cường và giảm nhờ **Drain**, **Embankment**, trạm bơm chống ngập, hồ điều hòa và công viên cây xanh.
_Avoid_: Flood level, puddle, wetness

**Quick Edit Mode (Chế độ Chỉnh sửa Nhanh)**:
Trạng thái kích hoạt khi nhấn giữ chuột trái ~450ms lên một **Tile**, cho phép kéo thả di dời (với **Structure** đặt tay) hoặc mở menu nổi Di chuyển / Xóa.
_Avoid_: Context mode, drag mode, move tool
