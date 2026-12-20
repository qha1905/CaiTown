# Dùng HTML5 Canvas 2D + OffscreenCanvas Sprite Caching

Chúng ta chọn vẽ thế giới isometric bằng HTML5 Canvas 2D thuần kết hợp bộ nhớ đệm sprite vector trên `OffscreenCanvas` thay vì dùng PixiJS v8 (WebGL).

## Considered Options

- **PixiJS v8 (WebGL):** Đạt trần hiệu năng cao hơn cho map rất lớn (>128×128) và nhiều shader/particle, nhưng thêm boilerplate WebGL, bundle nặng hơn và khó debug khi vẽ procedural vector kiến trúc Việt Nam (mái ngói, ban công, bảng hiệu, đèn đường).
- **HTML5 Canvas 2D + OffscreenCanvas cache:** API vector 2D sắc nét, dễ tùy biến và debug; đạt ổn định 60 FPS trên lưới 48×48 nhờ viewport culling và sprite stamp đã cache sẵn.
