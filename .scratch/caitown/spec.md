# Spec: CaiTown — Game Xây Dựng Thành Phố 2D Isometric Phong Cách Việt Nam

**Status:** ready-for-agent

## Problem Statement

Người chơi muốn trải nghiệm một tựa game xây dựng và quản lý thành phố 2D isometric chạy mượt trực tiếp trên trình duyệt web, lấy cảm hứng từ cấu trúc gameplay và HUD trực quan của TheoTown nhưng sở hữu đồ họa vector hiện đại sắc nét (không pixel-art thô, không phụ thuộc link ảnh ngoài) và bản sắc Việt Nam rõ nét: kiến trúc nhà ngói/nhà ống/chợ quê/Cầu Rồng/Landmark, giao thông xe máy, địa hình 4 vùng miền và cơ chế mưa bão – triều cường – ngập lụt gắn chặt với quản lý đô thị.

## Solution

Xây dựng **CaiTown** bằng React + TypeScript + Vite + Tailwind CSS kết hợp HTML5 Canvas 2D (`OffscreenCanvas` sprite caching) và Zustand. Game tách biệt hoàn toàn vòng lặp mô phỏng (Simulation Loop) với React UI để giữ ổn định 60 FPS trên lưới 48×48 ô có 4 mức `Elevation`, cung cấp màn hình Chọn Bản Đồ đa vùng (`Region`), menu xây dựng phân cấp, cơ chế nhấn giữ chuột **Quick Edit Mode** để di chuyển/xóa công trình, hệ thống thời tiết nhiệt đới & ngập lụt đô thị 3 lớp chống ngập, tiến trình 5 cấp mở khóa kép (Dân số + Kinh tế), chu kỳ Ngày/Đêm, Minimap tương tác và tự động lưu nhiều `Region` vào `localStorage` kèm Export/Import JSON.

## User Stories

1. As a player, I want to choose from 4 Vietnamese **Biome** templates (Làng Quê Bắc Bộ, Miền Tây Sông Nước, Đô Thị Ven Sông, Thành Phố Biển Miền Trung) in a **Region** Selector before playing, so that each city has unique **Elevation**, water layout, and weather risks.
2. As a player, I want to create, rename, delete, export (JSON), and import (JSON) multiple independent **Regions**, so that I can manage several Vietnamese cities in parallel without losing progress.
3. As a player, I want to return to the **Region** Selector from the bottom-left corner at any time with automatic saving, so that switching cities feels safe and instant.
4. As a player, I want smooth pan (right/middle drag, WASD/arrow keys), cursor-centered zoom (mouse wheel), and basic touch pan/long-press on the 48×48 isometric map, so that I can inspect both macro layouts and street-level details effortlessly.
5. As a player, I want high-resolution procedural Vietnamese isometric sprites cached offscreen (tiled roofs, balconies, signage, greenery, street lamps, soft shadows) with no external image links, so that the game loads instantly and looks sharp at every zoom level.
6. As a player, I want a collapsible top-down build menu with breadcrumb navigation (`Tất cả > Danh mục > Công trình`) across Traffic, **Zones**, Utilities & Drainage, Services & Parks, and Landmarks, so that finding and placing structures is fast and familiar.
7. As a player, I want **Roads** (đất đỏ, bê tông nông thôn, nhựa 2 làn, đại lộ cây xanh, quốc lộ, cao tốc) to auto-tile intersections, curves, and bridges over water, so that building realistic road networks takes minimal clicks.
8. As a player, I want to designate Residential, Commercial, and Industrial **Zones** that automatically grow and upgrade Vietnamese **Structures** (nhà cấp 4 → nhà ống → chung cư; tiệm tạp hóa/cà phê → chợ/shophouse → TTTM/văn phòng; ruộng lúa → xưởng thủ công → KCN) when connected to **Roads** and supplied with power and water.
9. As a player, I want power and water to propagate automatically from generators/water towers through service radii and connected **Roads**/adjacent **Structures**, so that I focus on city layout rather than tediously dragging underground pipes tile by tile.
10. As a player, I want to install inline **Drain** upgrades directly on **Road** **Tiles**, place auto-tiled **Embankments** along waterfront **Tiles**, and build pump stations and retention lakes with visible service radii, so that I can proactively defend against floods without wasting road-adjacent land unnecessarily.
11. As a player, I want multi-tile **Structures** (`2×2` and `3×3` such as Chợ Bến Thành, Bệnh viện đa khoa, Cầu Rồng, Đại học, KCN, Landmark) anchored cleanly to an **Anchor Tile**, so that iconic buildings feel grand and proportionally accurate.
12. As a player, I want to long-press (~450ms) any built **Tile** to see a radial progress ring and enter **Quick Edit Mode**: dragging a movable **Structure** to preview valid (green) or blocked (red) placement and relocate it for 10% build cost, or releasing in place to open a floating context menu (Move / Demolish with 50% refund).
13. As a player, I want long-pressing on **Roads**, **Embankments**, or **Drain**-upgraded tiles to offer demolition (50% refund) only, and long-pressing a grown **Zone** **Structure** to offer demolition back to an empty **Zone**/land **Tile**, so that editing never causes broken utility or footprint states.
14. As a player, I want a Bulldoze tool on the left toolbar to drag-demolish multiple **Roads**, **Zones**, or **Structures** rapidly with dust feedback and 50% refund.
15. As a player, I want a live tropical **Weather** cycle (Nắng ráo, Mưa rào/Mưa giông, Bão nhiệt đới) with rain particles, lightning flashes, wind-swaying trees, wet darkened roads, and a short-term forecast widget, so that I can prepare drainage and embankments before storms hit.
16. As a player, I want every **Tile** to compute live **Water Accumulation** from rainfall, **Elevation**, river/sea proximity (tidal surge), and drainage mitigation (**Drain**, **Embankment**, pump stations, retention lakes, parks), rendering animated flood ripples and slowing traffic/reducing happiness/triggering `!` flood icons.
17. As a player, I want severe storm damage to lightly damage unprotected buildings (never permanently deleting them), displaying a wrench warning and 50% efficiency until repaired via a single-building button or an advisor "Sửa tất cả" action at 15–20% build cost.
18. As a player, I want a Settings toggle to disable severe storms for a relaxing playstyle while keeping sunny and light rain ambiance.
19. As a player, I want Vietnamese vehicles (predominantly motorbikes, plus cars, buses, trucks, fire engines, ambulances) to drive on connected **Roads**, slow down in rain/floods, and accumulate `trafficLoad` for the Traffic Heatmap and congestion warnings.
20. As a player, I want 6 Heatmap overlays (Điện, Nước, Thoát nước/Nguy cơ ngập, Giao thông, Ô nhiễm, Hạnh phúc) accessible from the left toolbar, so that I can diagnose bottlenecks visually.
21. As a player, I want a 5-tier dual-condition progression circle (Population AND Budget: Cấp 1 Xóm Nhỏ → Cấp 2 Làng Quê 150 dân + 15K → Cấp 3 Thị Trấn 500 dân + 50K → Cấp 4 Thị Xã 1.500 dân + 150K → Cấp 5 Thành Phố 4.000 dân + 400K), with locked items showing lock badges/requirement tooltips and a celebration modal on level-up.
22. As a player, I want an Auto / Always Day / Always Night toggle with smooth dusk/dawn lighting, glowing street lamps, and lit windows at night.
23. As a player, I want a real-time interactive Minimap in the bottom-right corner with a camera viewport rectangle that supports clicking/dragging to pan.
24. As a player, I want procedural Web Audio API sound effects (place, demolish, rain ambience, thunder, level-up) with a mute toggle in Settings.
25. As a player, I want a Vietnamese Advisor bar at the bottom with contextual alerts (upcoming tropical depression, heavy local flooding, power/water shortages, traffic jams, storm damage), a "Đi tới vị trí" camera jump button, and a dismiss button.
26. As a player, I want an Inspect tool (magnifying glass) to click any **Tile** and view its **Elevation**, **Water Accumulation**, utility coverage, service coverage, damage/repair status, and building stats.
27. As a player, I want Esc to cancel active tools/popups and Space to pause/resume simulation speed (Pause / 1x / 2x / 3x), with 1 game month equal to 30 seconds at 1x speed.

## Implementation Decisions

- **Kiến trúc & Tách biệt State:** Dùng React + TypeScript + Vite + Tailwind CSS cho HUD/menus/modals; HTML5 Canvas 2D thuần + `OffscreenCanvas` sprite caching (theo ADR-0001) cho world renderer; Zustand làm cầu nối state giữa pure simulation engine và React UI (game loop cập nhật canvas trực tiếp bằng `requestAnimationFrame`, chỉ phát snapshot UI có kiểm soát để đạt 60 FPS).
- **Lưới địa hình & Footprint:** Bản đồ cố định 48×48 **Tiles** với 4 mức **Elevation** (`0` = nước sâu, `1` = đất thấp ven sông/biển dễ ngập triều cường, `2` = đồng bằng, `3` = đồi cao). Công trình nhiều ô (`2×2`, `3×3`) dùng **Anchor Tile** `(originX, originY)` và footprint `(width, height)`. Mỗi **Region** mới khởi đầu với ngân sách `12.000 VNĐ`.
- **Lan truyền tiện ích & Chống ngập 3 lớp (theo ADR-0002):** Điện và Nước lan truyền tự động theo bán kính nguồn phát và dẫn dọc mạng lưới **Road**/công trình liền kề. **Drain** là thuộc tính nâng cấp (`drainageLevel`) nằm trực tiếp trên ô **Road**; **Embankment** là lớp auto-tile đặt dọc **Tile** ven nước (`elevation = 1` hoặc giáp `elevation = 0`); trạm bơm chống ngập và hồ điều hòa là **Structure** có bán kính phục vụ.
- **Công thức ngập lụt (tổng quát):** Mỗi tick thời tiết, `Water Accumulation` trên mỗi **Tile** thay đổi dựa trên: `+ lượng mưa hiện tại` + `+ triều cường (nếu elevation <= 1 hoặc gần nước không có Embankment chắn)` `- khả năng thoát nước tự nhiên (elevation + công viên/đất xanh)` `- Drain trên Road lân cận` `- bán kính Trạm bơm / Hồ điều hòa`. Vượt ngưỡng hiển thị sóng nước ngập, giảm tốc xe, giảm hiệu suất/thuế và hiện icon `!`.
- **Thời gian & Tiến trình:** 1 tháng game = 30 giây ở tốc độ `1x` (15s ở `2x`, 10s ở `3x`). Thu thuế, trừ chi phí bảo trì, cập nhật tăng trưởng RCI và kiểm tra lên cấp kép mỗi cuối tháng. Hệ thống Ngày/Đêm hỗ trợ 3 chế độ: Tự động / Luôn ngày / Luôn đêm.
- **Quy ước ngôn ngữ:** 100% văn bản hiển thị trong game (HUD, tên công trình, tooltip, Cố vấn, modal) bằng Tiếng Việt; toàn bộ tên định danh trong code, types và comments kỹ thuật bằng Tiếng Anh.
- **Quick Edit Mode:** Nhận diện long-press ~450ms bằng pointer events kèm radial progress ring quanh con trỏ. Với **Structure** đặt tay: cho phép kéo thả (phí 10%, preview xanh/đỏ) hoặc menu nổi Di chuyển / Xóa (hoàn 50%). Với **Road**/**Embankment**/**Drain**: chỉ mở Xóa (hoàn 50%). Với **Zone** đã mọc nhà: chỉ mở Phá dỡ về trạng thái ô trống/zone trống.
- **Phương tiện:** Sinh theo mật độ dân số/thương mại (xe máy chiếm đa số), di chuyển theo làn trên đồ thị **Road** liên thông; cập nhật `trafficLoad` lên ô đường để vẽ Heatmap Giao thông và cảnh báo kẹt xe.
- **Âm thanh:** Web Audio API procedural (tổng hợp SFX click xây nhà, phá dỡ, mưa, sấm chớp, lên cấp), tắt/bật trong Cài đặt.
- **Lưu trữ:** Mỗi **Region** lưu thành một khóa riêng trong `localStorage` (`caitown_region_<id>`) cùng khóa danh mục (`caitown_regions`). Auto-save mỗi 30 giây và khi rời bản đồ; hỗ trợ Export/Import file `.json`.
- **Cảnh báo & Hư hại bão:** Hư hại do bão nhiệt đới không xóa công trình vĩnh viễn mà đặt cờ `damaged` (giảm 50% hiệu suất, hiện icon cờ lê), sửa chữa với phí 15–20% giá xây qua Inspect modal hoặc nút "Sửa tất cả" của Cố vấn. Công tắc Cài đặt cho phép tắt bão lớn.

## Testing Decisions

- **Nguyên tắc:** Chỉ kiểm thử hành vi bên ngoài qua API công khai, không test chi tiết cài đặt nội bộ hay render DOM.
- **Seam 1 — `CitySimulation` (Pure TypeScript, Vitest):**
  - Sinh địa hình 4 **Biome** tạo đúng 48×48 **Tiles**, mức **Elevation**, nước và khởi đầu `12.000 VNĐ`.
  - Đặt/di chuyển/xóa **Road** (gồm auto-tiling bitmask và cầu qua nước), **Drain**, **Embankment**, **Zone** và **Structure** multi-tile (`1×1`, `2×2`, `3×3`) tuân thủ **Anchor Tile**, va chạm, phí 10% di chuyển và hoàn 50% phá dỡ.
  - Quy tắc **Quick Edit Mode**: không cho di chuyển **Road**/**Embankment**/**Zone** đã mọc nhà.
  - Lan truyền Điện/Nước tự động dọc **Road** và bán kính nguồn phát.
  - Tính **Water Accumulation** & ngập lụt: mưa lớn làm ngập vùng thấp bê tông hóa dày; nâng cấp **Drain**, đặt **Embankment**, trạm bơm hoặc công viên làm giảm ngập rõ rệt.
  - Chu kỳ thời tiết, hư hại bão nhẹ (không mất công trình) và sửa chữa; tắt bão lớn ngăn hư hại.
  - Simulation tick theo tháng: tăng trưởng RCI, thu thuế, chi phí duy trì, hạnh phúc, kiểm tra điều kiện kép lên cấp 5 mốc và danh sách công trình mở khóa.
  - Serialize/deserialize JSON bảo toàn toàn bộ trạng thái **Region**.
- **Seam 2 — `IsoProjection` (Pure Math, Vitest):**
  - Chuyển đổi hai chiều `gridToScreen ↔ screenToGrid` chính xác và đối xứng với mọi mức **Elevation**, pan offset và zoom factor.
- **Kiểm chứng trực quan (Manual/Browser):** Xác minh `vite build` sạch lỗi TypeScript, chạy dev server kiểm tra sprite HD vector, auto-tiling, hiệu ứng mưa/chớp/ngập, Ngày/Đêm, Minimap và Long-press UX trên trình duyệt.

## Out of Scope

- Backend server, multiplayer, bảng xếp hạng online hoặc tài khoản người dùng.
- File hình ảnh/spritesheet/mp3 từ nguồn bên ngoài.
- Hệ thống đường ống nước ngầm và đường dây điện kéo thủ công từng ô.
- Mô phỏng đường đi A* riêng cho từng công dân cá nhân.
- Chỉnh sửa địa hình tự do (terraforming nâng/hạ đất) trong phiên bản đầu.

## Further Notes

- Thuật ngữ miền thống nhất trong [GLOSSARY.md](file:///d:/CaiTown/GLOSSARY.md).
- Các quyết định kiến trúc bất biến ghi tại [0001-canvas-2d-procedural-sprites.md](file:///d:/CaiTown/docs/adr/0001-canvas-2d-procedural-sprites.md) và [0002-utility-propagation-and-drainage-layers.md](file:///d:/CaiTown/docs/adr/0002-utility-propagation-and-drainage-layers.md).
- Tên hiển thị mặc định của game là `CaiTown`, đặt trong một file cấu hình chung để dễ đổi tên sau này.
