# Smart Timetable Sync — Classic Editorial UI & Stitch Design Blueprint

> Tài liệu này gộp toàn bộ cấu trúc giao diện từ **5 file React UI** (`App.tsx`, `CalendarView.tsx`, `ActivitiesView.tsx`, `ConflictsView.tsx`, `SettingsView.tsx`) thành một bản thiết kế thống nhất theo phong cách **Cổ điển Học thuật (Classic Academic / Dark & Light Academia)** với hệ thống **phông chữ Serif tiếng Việt tinh tế**, sẵn sàng dùng làm `DESIGN.md` hoặc copy-paste từng prompt vào **Google Stitch**.

---

## 1. Triết lý thẩm mỹ & Phong cách chủ đạo (Design Philosophy)

- **Chủ đề (Aesthetic Direction):** *Classic Academic Ledger & Editorial Planner* — Lấy cảm hứng từ sổ niên giám đại học châu Âu, bìa sách cổ điển, giấy ngà in chữ chì (Light Mode) và thư viện gỗ sồi ánh đồng cổ (Dark Mode).
- **Cảm giác thị giác:** Trang nhã, tĩnh lặng, rõ ràng như một cuốn sổ kế hoạch giấy cao cấp; loại bỏ hoàn toàn kiểu bo góc quá tròn (`rounded-2xl`) và màu neon công nghiệp, thay bằng đường kẻ mảnh (`1px hairline`), khung viền kép cổ điển ở tiêu đề lớn, góc bo nhẹ (`4px–6px`) và tem nhãn kiểu con dấu in (`stamp badges`).

---

## 2. Hệ thống Phông chữ (Typography — Hỗ trợ 100% Tiếng Việt sắc nét)

Tất cả phông chữ dưới đây đều có sẵn trên Google Fonts và hiển thị đầy đủ dấu tiếng Việt:

1. **Tiêu đề chính & Đầu mục (Display & Headings):**
   - Font: **`Playfair Display`** (hoặc **`Cormorant Garamond`**)
   - Đặc trưng: Serif cổ điển có độ tương phản nét thanh – nét đậm sang trọng.
   - Ứng dụng: Tên ứng dụng (*Smart Timetable*), tiêu đề trang (`Tổng quan`, `Thời khóa biểu`...), số thống kê lớn trên thẻ KPI, tiêu đề Modal.
   - Quy tắc: `font-weight: 600–700`, `letter-spacing: -0.01em`, có thể dùng chữ nghiêng (`italic`) cho dòng phụ đề trang.

2. **Nội dung & Nhãn giao diện (Body & Controls):**
   - Font: **`Lora`** (cho nội dung văn bản, tên môn học, mô tả) kết hợp **`Plus Jakarta Sans`** hoặc **`Be Vietnam Pro`** (cho nút bấm, badge nhỏ `11px–12px`, nhãn form để giữ độ sắc nét tối đa).
   - Quy tắc: `line-height: 1.55`, màu mực dịu mắt không gây chói.

3. **Số liệu thời gian, Mã lớp & Token (Monospace / Tabular Numbers):**
   - Font: **`IBM Plex Mono`** (hoặc **`JetBrains Mono`**) với `font-variant-numeric: tabular-nums`.
   - Ứng dụng: Khung giờ (`07:00 – 11:30`), mã lớp học phần, số phút trùng lịch, nhật ký đồng bộ (`+2 / ~1 / -0`), đoạn mã Console lấy JWT Token.

---

## 3. Bảng màu Cổ điển (Color Palette)

### Chế độ Sáng — *Warm Parchment & Oxford Ink (Khuyên dùng mặc định cho nét cổ điển)*
| Vai trò | Mã màu | Mô tả |
| :--- | :--- | :--- |
| **Nền trang chính (`bg-canvas`)** | `#F6F1E7` | Giấy ngà ấm (Warm Aged Parchment) |
| **Nền thẻ / Bảng / Sidebar (`bg-surface`)** | `#FCF9F2` | Giấy kem sáng mịn (Ivory Paper) |
| **Nền ô nhập liệu / Bảng phụ (`bg-subtle`)** | `#EFE8DA` | Giấy linen trầm |
| **Viền mảnh (`border-hairline`)** | `#D8CEBE` | Đường kẻ chì mảnh `1px` |
| **Viền nhấn / Phân cách kép (`border-strong`)** | `#B8AA95` | Kẻ khung sổ cái cổ điển |
| **Mực chính (`text-primary`)** | `#1E1B18` | Mực đen nâu than (Charcoal Sepia Ink) |
| **Mực phụ (`text-secondary`)** | `#5E554B` | Nâu hạt dẻ trầm (Walnut Muted) |
| **Mực chú thích (`text-muted`)** | `#8A7F72` | Xám cát cổ điển |
| **Màu nhấn chính (`accent-primary`)** | `#234236` | Xanh lá thư viện Oxford (Deep Library Green) |
| **Màu nhấn phụ (`accent-gold`)** | `#9C7832` | Đồng cổ / Mạ vàng (Antique Brass) |
| **Cảnh báo / Xung đột (`accent-crimson`)** | `#8E2A23` | Đỏ sáp niêm phong (Wax Seal Burgundy) |
| **Thành công / Đã kết nối (`accent-sage`)** | `#2E604A` | Xanh thảo mộc (Botanical Emerald) |

### Chế độ Tối — *Dark Academia Mahogany Library*
| Vai trò | Mã màu | Mô tả |
| :--- | :--- | :--- |
| **Nền trang chính (`bg-canvas`)** | `#151311` | Gỗ mun / Da thuộc tối (Deep Espresso Leather) |
| **Nền thẻ / Sidebar (`bg-surface`)** | `#1E1B18` | Gỗ óc chó sẫm (Dark Walnut) |
| **Nền phụ (`bg-subtle`)** | `#27231F` | Nâu khói ấm |
| **Viền mảnh (`border-hairline`)** | `#38322C` | Viền đồng xỉn `1px` |
| **Mực chính (`text-primary`)** | `#EFE9DF` | Kem giấy cổ |
| **Mực phụ (`text-secondary`)** | `#A89E91` | Xám trà ấm |
| **Màu nhấn chính (`accent-primary`)** | `#C6A15B` | Vàng đồng cổ (Burnished Gold) |
| **Cảnh báo / Xung đột (`accent-crimson`)** | `#B8443A` | Đỏ gạch cổ (Terracotta Crimson) |
| **Thành công (`accent-sage`)** | `#568F73` | Xanh ngọc thạch trầm |

---

## 4. Quy chuẩn Thành phần Giao diện (Component Styling Rules)

- **Bo góc (Border Radius):** Chỉ dùng góc bo nhỏ cổ điển `4px` (`rounded`) cho nút/input và `6px` (`rounded-md`) cho thẻ lớn; tuyệt đối không bo tròn kiểu bong bóng.
- **Đổ bóng (Shadows):** Bóng giấy phẳng nhẹ `0 1px 3px rgba(30, 27, 24, 0.06)`, tập trung vào đường viền `1px solid` sắc sảo thay vì blur dày.
- **Đường kẻ trang trí (Editorial Dividers):** Header của trang có đường kẻ đôi mảnh (`border-b-4 border-double`) gợi liên tưởng tờ báo học thuật hoặc sổ kế hoạch cổ.
- **Nút bấm (Buttons):**
  - *Primary:* Nền `#234236` (Light) / `#C6A15B` (Dark), chữ in hoa nhẹ hoặc chữ serif/sans bán đậm, viền mảnh tinh tế.
  - *Secondary:* Nền trong suốt hoặc màu giấy `#FCF9F2`, viền `1px solid #B8AA95`.
- **Thẻ sự kiện (Event Cards):** Có vạch mực dọc bên trái dày `3px–4px` biểu thị loại sự kiện (Lịch học: Xanh Navy cổ `#2B4C7E`, Thi cử: Vàng hổ phách `#A66E1E`, Xung đột: Đỏ Burgundy `#8E2A23`).

---

## 5. Cấu trúc Tổng thể & 6 Màn hình (Tổng hợp đầy đủ từ 5 file `.tsx`)

### Khung Layout Chung (Từ `App.tsx`)
1. **Sidebar trái cố định (Desktop `260px`, Mobile thu gọn ngang):**
   - **Logo & Định danh:** Biểu tượng monogram cổ điển `ST` đặt trong khung vuông viền mảnh kép + Tiêu đề Serif **Smart Timetable** + Phụ đề nhỏ nghiêng *sv.nctu.edu.vn Sync*.
   - **6 mục điều hướng chính:**
     1. `Tổng quan` (icon Dashboard)
     2. `Lịch trực quan` (icon Calendar)
     3. `Thời khóa biểu` (icon BookOpen)
     4. `Hoạt động cá nhân` (icon Activity)
     5. `Xung đột lịch` (icon AlertTriangle + huy hiệu đếm số xung đột màu đỏ Burgundy `openConflictsCount`)
     6. `Cài đặt` (icon Settings)
   - **Hộp Trạng thái kết nối (Cuối Sidebar):** Khung viền mảnh kiểu tem chứng nhận hiển thị trạng thái chấm tròn xanh/xám cho 2 dịch vụ:
     - `NCTU Portal` (connected / disconnected)
     - `Google Calendar` (connected / disconnected)
2. **Thanh Header trên cùng (Main Content Header):**
   - Bên trái: Tiêu đề màn hình hiện tại (Font `Playfair Display`, cỡ lớn `24px–28px`) + Dòng phụ đề nghiêng: *"Múi giờ: Asia/Ho_Chi_Minh · Đồng bộ tự động & phát hiện xung đột thời gian thực"* + đường kẻ đôi phân cách bên dưới.
   - Bên phải (3 nút công cụ):
     - Nút chuyển đổi giao diện **Sáng (Giấy ngà) / Tối (Thư viện gỗ)** (icon Mặt trời / Mặt trăng).
     - Nút **Chuông Thông báo** (có số đếm chưa đọc `unreadNotificationsCount`). Khi mở ra là popover kiểu phiếu thông báo có nút *"Đánh dấu đã đọc"* và danh sách thông báo (`title`, `message`, trạng thái đã đọc/chưa đọc).
     - Nút chính **"Đồng bộ ngay"** (icon `RefreshCw` xoay khi đang đồng bộ `Đang đồng bộ...`).

---

### Màn hình 1: Tổng quan — `dashboard` (Từ `App.tsx`)
- **Hàng 1 — 4 Thẻ Chỉ số Học thuật (4 KPI Ledger Cards):**
  1. **Lịch học hôm nay:** Số lớn font Serif (`todaySessions.length`) + chú thích *"Tuần này: X buổi"*.
  2. **Hoạt động hôm nay:** Số lớn (`upcomingActivities.length`) + chú thích *"Đã lên lịch cá nhân"*.
  3. **Xung đột chưa xử lý:** Số lớn (`openConflictsCount`, tô viền đỏ Burgundy nếu `> 0`) + link điều hướng *"Mở Conflict Center →"*.
  4. **Google Calendar:** Hiển thị email đã kết nối (`googleEmail`) hoặc *"Chưa kết nối"* + link *"Cấu hình kết nối →"*.
- **Hàng 2 — Chia 2 cột cân đối (`2 Columns`):**
  - **Cột trái — "Lịch học hôm nay":** Danh sách các buổi học trong ngày dạng thẻ thư mục. Mỗi buổi hiển thị: Tên môn học (đậm), Phòng học · Giảng viên, Khung giờ font monospace (`07:30 – 11:00`) kèm nhãn `Tiết X` hoặc nguồn đồng bộ. Nếu trống hiển thị câu chữ nghiêng *"Hôm nay không có lịch học nào."*
  - **Cột phải — "Nhật ký đồng bộ gần đây":** Bảng/danh sách sổ nhật ký (`recentLogs`). Mỗi dòng có icon trạng thái (Thành công / Không đổi / Lỗi), loại đồng bộ (`syncType`), thống kê biến động font monospace `+created / ~updated / -cancelled` và mốc giờ thực hiện.

---

### Màn hình 2: Lịch trực quan — `calendar` (Từ `CalendarView.tsx`)
- **Thanh điều khiển lịch (Calendar Toolbar):**
  - Cụm điều hướng trái: Nút `<` (Lùi), nút `"Hôm nay"`, nút `>` (Tiến) + Tiêu đề Tháng & Năm bằng font Serif lớn (ví dụ: *Tháng Mười Hai, 2026*).
  - Cụm chuyển chế độ xem bên phải (Segmented Switch kiểu thẻ mục lục): `Ngày` | `Tuần` | `Tháng`.
- **Lưới Lịch Sổ Cái (Planner Grid — 1 cột cho Ngày, 7 cột cho Tuần/Tháng):**
  - Kẻ khung kiểu trang lịch bàn cổ điển, ô ngày hôm nay (`isToday`) được tô nền giấy đậm hơn nhẹ kèm số ngày khoanh tròn màu mực nhấn.
  - Các thẻ sự kiện bên trong từng ngày có vạch màu bên trái (`3px`):
    - Lịch học thường: Xanh cổ điển; Lịch thi (`isExam`): Vàng đồng; Tạm ngưng (`suspended`): Xám tro; Xung đột (`hasConflict`): Viền & nền phớt đỏ Burgundy kèm icon tam giác cảnh báo.
    - Nội dung thẻ: Tên sự kiện, Giờ bắt đầu – kết thúc (`HH:mm – HH:mm`), Phòng/Cơ sở.
- **Hộp thoại Chi tiết Sự kiện (Event Detail Modal khi bấm vào 1 sự kiện):**
  - Khung giấy nổi ở giữa màn hình có viền mảnh trang trọng:
  - Tem phân loại (`Lịch học trường` hoặc `Hoạt động cá nhân`), Tiêu đề môn/hoạt động font Serif lớn, nút `Đóng`.
  - Chi tiết có icon mảnh: Ngày & Khung giờ, Địa điểm (`campus · building · room`), Giảng viên, Ghi chú phụ (`subtitle`), và hộp cảnh báo đỏ Burgundy nếu sự kiện đang vướng xung đột lịch.

---

### Màn hình 3: Thời khóa biểu — `timetable` (Từ `App.tsx`)
- **Phần 1 — Lưới Thẻ Học phần (Course Cards — 3 cột):**
  - Mỗi môn học là một phiếu thư mục (Index Card): Mã lớp học phần font monospace (`classCode`), Tên học phần font Serif đậm (`courseName`), Học kỳ & Số tín chỉ (`Học kỳ hiện tại · 3 TC`).
- **Phần 2 — Bảng Sổ cái Thời khóa biểu chi tiết (Classic Ledger Table):**
  - Gồm 6 cột kẻ dòng ngang thanh lịch:
    1. `Môn học` (`title`)
    2. `Thời gian` (Ngày `dd/mm/yyyy` · Giờ `HH:mm–HH:mm` bằng font monospace)
    3. `Phòng / Cơ sở` (`room · building · campus`)
    4. `Giảng viên` (`lecturer`)
    5. `Trạng thái` (Tem chữ nhỏ: `active` xanh lá trầm, `suspended`/`cancelled` đỏ sáp, `exam` vàng đồng)
    6. `Google` (`googleSyncStatus`)
- **Phần 3 — Lịch sử thay đổi thời khóa biểu (`Timetable Change History`):**
  - Khung sổ theo dõi biến động từ nhà trường: Tiêu đề *"Lịch sử thay đổi thời khóa biểu (N)"* + chú thích *"Tự động ghi lại mọi thay đổi từ trường"*.
  - Mỗi bản ghi hiển thị: Tem loại thay đổi (`CREATED`, `UPDATED`, `CANCELLED`, `SUSPENDED`), tên môn học, tóm tắt thay đổi, so sánh giá trị cũ gạch ngang (`oldValue`) → giá trị mới (`newValue`), và ngày giờ phát hiện.

---

### Màn hình 4: Hoạt động cá nhân — `activities` (Từ `ActivitiesView.tsx`)
- **Bố cục 2 cột bất đối xứng (`5/12` bên trái — `7/12` bên phải):**
  - **Cột trái — Biểu mẫu "Thêm hoạt động cá nhân":**
    - Ô nhập `Tên hoạt động` (placeholder: *"Ví dụ: Gym, Tự học C++, Ngủ..."*).
    - Hàng đôi: `Danh mục` (input text, ví dụ *"Gym / Sức khỏe"*) + `Màu hiển thị` (ô chọn màu).
    - Hàng đôi: `Giờ bắt đầu` (`type="time"`) + `Giờ kết thúc` (`type="time"`).
    - Ô chọn `Lặp lại`: *Hàng tuần (chọn thứ)* | *Mỗi ngày* | *Một lần (hôm nay)*.
    - Bộ nút chọn `Các ngày trong tuần` (hiện khi chọn Hàng tuần): 7 nút vuông cổ điển `T2`, `T3`, `T4`, `T5`, `T6`, `T7`, `CN`.
    - Hàng đôi: `Mức độ linh hoạt` (*Cố định (Bảo vệ)* | *Linh hoạt (Đề xuất dời)* | *Không bắt buộc*) + `Ưu tiên & Đệm (phút)` (Select *Cao / TB / Thấp* kèm ô số phút đệm `0–60`).
    - Nút bấm toàn chiều ngang: **"Thêm hoạt động"**.
  - **Cột phải — "Danh sách hoạt động (N)":**
    - Khi trống: Khung viền nét đứt cổ điển hướng dẫn thêm lịch cá nhân để hệ thống bảo vệ khung giờ.
    - Khi có dữ liệu: Danh sách thẻ có vạch màu cá nhân bên trái (`4px`), hiển thị Tên hoạt động, tem Danh mục, tem Linh hoạt (`Cố định` kèm icon khiên `Shield` hoặc `Linh hoạt` kèm icon `Sparkles`), khung giờ monospace, thứ lặp lại, và nút `Xóa` (icon thùng rác) bên phải.

---

### Màn hình 5: Xung đột lịch — `conflicts` (Từ `ConflictsView.tsx`)
- **Phần đầu:** Tiêu đề Serif *"Xung đột đang chờ xử lý (N)"* + mô tả cơ chế tự động phát hiện trùng lịch giữa trường, lịch cá nhân và Google Calendar.
- **Trạng thái không có xung đột:** Khung giấy viền đứt trang nhã ở giữa trang với dấu tích xanh thảo mộc, dòng chữ *"Không có xung đột nào — Lịch học và hoạt động cá nhân của bạn đang hài hòa."*
- **Danh sách Phiếu Xử lý Xung đột (Open Conflict Cards):**
  - Mỗi xung đột là một phiếu cảnh báo viền đỏ Burgundy mảnh:
    - Dòng đầu: Tem mức độ (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`) + Thông tin *"Trùng X phút · Lý do phát sinh"*.
    - **Khung đối chiếu 2 sự kiện song song (2-Column Comparison):**
      - Hộp A (`Lịch học trường` / `Sự kiện A`): Tên môn + Ngày giờ bắt đầu.
      - Hộp B (`Hoạt động cá nhân` / `Google Calendar ngoài` / `Lịch học khác`): Tên hoạt động + Ngày giờ bắt đầu.
    - **Khu vực Đề xuất dời lịch thông minh (`suggestions`):** Danh sách các nút gợi ý màu xanh thảo mộc *"→ Chuyển sang [Khung giờ mới]"* để giải quyết bằng 1 cú nhấp.
    - **Hàng nút quyết định thủ công:** Nút *"Giữ nguyên lịch cũ"* và nút *"× Bỏ qua cảnh báo"*.
- **Phần cuối — "Lịch sử xung đột (N)":** Danh sách thu gọn các xung đột đã giải quyết (`Sự kiện A vs Sự kiện B`, ghi chú cách xử lý và tem trạng thái `RESOLVED` / `IGNORED`).

---

### Màn hình 6: Cài đặt — `settings` (Từ `SettingsView.tsx`)
- **Bố cục Lưới 2 cột trên + 1 khối rộng trải ngang bên dưới:**
  1. **Khối trái — "Kết nối Cổng Sinh Viên (sv.nctu.edu.vn)":**
     - Tiêu đề kèm tem *"Đã kết nối"* nếu `connected`.
     - Hộp thông tin sinh viên khi đã kết nối: Tên sinh viên + Mã số SV, thời điểm đồng bộ gần nhất, nút *"Ngắt kết nối trường"*.
     - Hộp hướng dẫn *"Cách lấy Token an toàn (không lưu mật khẩu)"*: 2 bước hướng dẫn + khung mã lệnh `fetch('/api/browser-auth/refresh'...)` bằng font monospace kèm nút `Copy`.
     - Form kết nối: Ô `Access Token (JWT)` (textarea 2 dòng), ô `Refresh Token (tùy chọn)`, thông báo phản hồi, và nút **"Kết nối & Lấy thời khóa biểu"**.
  2. **Khối phải — "Google Calendar (OAuth 2.0)":**
     - Tiêu đề kèm tem email Google khi đã kết nối.
     - Trạng thái chưa kết nối: Đoạn giải thích quyền an toàn + nút **"Kết nối tài khoản Google"**.
     - Trạng thái đã kết nối: Dropdown *"Calendar đích để đồng bộ"*, 2 ô tích chọn (*"Tự động đồng bộ khi có thay đổi"*, *"Xem trước thay đổi trước khi đồng bộ"*), ô nhập số *"Nhắc nhở trước giờ học (phút)"*, và cụm 3 nút dưới cùng: **"Lưu cấu hình Google"** | **"Đồng bộ ngay"** | **"Ngắt"**.
  3. **Khối dưới trải ngang 2 cột — "Cài đặt đồng bộ nền & Khung giờ gợi ý":**
     - Góc phải tiêu đề có nút chuyển nhanh `Dark Mode / Light Mode`.
     - Lưới 5 ô thông số kiểu sổ cấu hình:
       1. `Chu kỳ kiểm tra API (giây)`
       2. `Giờ bắt đầu sinh hoạt`
       3. `Giờ kết thúc sinh hoạt`
       4. `Nghỉ giữa hoạt động (phút)`
       5. `Thời gian di chuyển (phút)`
     - Nút **"Lưu cài đặt"** kèm dòng thông báo xác nhận lưu thành công.

---

## 6. Prompt Mẫu Dùng Ngay Cho Google Stitch

> Khi đưa lên **https://stitch.withgoogle.com**, bạn có thể tải file `DESIGN.md` này lên làm Design System (hoặc dán đoạn prompt tổng dưới đây để Stitch dựng màn hình chuẩn xác ngay lần đầu):

```text
Thiết kế giao diện ứng dụng web Desktop "Smart Timetable Sync" (đồng bộ thời khóa biểu đại học sv.nctu.edu.vn & Google Calendar) theo phong cách Cổ điển Học thuật (Classic Academic / Editorial Planner).

Phong cách & Phông chữ:
- Tông màu giấy ngà ấm cổ điển (#F6F1E7 nền trang, #FCF9F2 bề mặt thẻ), đường kẻ mảnh 1px sắc nét (#D8CEBE), chữ mực than nâu (#1E1B18), điểm nhấn xanh thư viện Oxford (#234236), vàng đồng cổ (#9C7832) và đỏ sáp Burgundy (#8E2A23) cho cảnh báo xung đột.
- Phông chữ tiếng Việt thanh lịch: Tiêu đề dùng Serif cổ điển "Playfair Display", nội dung dùng "Lora" kết hợp "Be Vietnam Pro" cho nhãn nhỏ, khung giờ và mã học phần dùng monospace "IBM Plex Mono" thẳng cột.
- Bo góc nhỏ tinh tế (4px-6px), tiêu đề trang có đường kẻ đôi (double border) như sổ niên giám đại học.

Bố cục khung chính:
- Sidebar trái gồm monogram "ST", tên "Smart Timetable - sv.nctu.edu.vn Sync", 6 mục menu: Tổng quan, Lịch trực quan, Thời khóa biểu, Hoạt động cá nhân, Xung đột lịch (có badge đỏ đếm số xung đột), Cài đặt; phía dưới có hộp Trạng thái kết nối NCTU Portal & Google Calendar.
- Header trên cùng có tiêu đề trang chữ Serif lớn, dòng phụ đề nghiêng "Múi giờ: Asia/Ho_Chi_Minh · Đồng bộ tự động & phát hiện xung đột thời gian thực", nút đổi Sáng/Tối, chuông thông báo và nút chính "Đồng bộ ngay".
- Nội dung chính hiển thị màn hình Tổng quan: 4 thẻ KPI (Lịch học hôm nay, Hoạt động hôm nay, Xung đột chưa xử lý, Google Calendar) và 2 cột bên dưới gồm "Lịch học hôm nay" (tên môn, phòng, giảng viên, khung giờ tiết học) cùng "Nhật ký đồng bộ gần đây" (+tạo mới / ~cập nhật / -hủy).
```
