# Smart Timetable Sync — Trợ lý Quản lý Thời gian Thông minh

Ứng dụng đồng bộ thời khóa biểu thực tế từ cổng sinh viên **MyDNC (`sv.nctu.edu.vn`)** lên **Google Calendar**, kết hợp quản lý hoạt động cá nhân và phát hiện xung đột lịch theo thời gian thực.

## Kiến trúc & Công nghệ

- **Backend (`backend/`)**: Node.js, TypeScript, Express, Prisma ORM (SQLite mặc định, hỗ trợ PostgreSQL qua `DATABASE_URL`), Google Calendar API v3 (`googleapis`), Luxon (`Asia/Ho_Chi_Minh`), AES-256-GCM encryption cho token.
- **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons — Giao diện **Cổ điển Học thuật (Classic Academic Ledger)** thiết kế qua Google Stitch (`DESIGN.md`), hỗ trợ 2 chế độ **Giấy ngà (Light)** & **Thư viện gỗ tối (Dark)** với bộ phông chữ tiếng Việt `Playfair Display`, `Lora`, `Plus Jakarta Sans` & `IBM Plex Mono`.
- **Tích hợp API thực tế của trường (`api.nctu.edu.vn/mydnc`)**:
  - `GET /ems/academic/student-schedule/all` (ETag + SHA-256 diffing, hỗ trợ cả `ems` và `dkhp`)
  - `GET /ems/academic/students/me/registered-course-sections`
  - `GET /auth/sso/session`
  - `POST https://sv.nctu.edu.vn/api/browser-auth/refresh` (tự động làm mới token)
  - Xác thực qua `Authorization: Bearer <token>` + `SSO-DHNCT-Authorization: <token>`

## Hướng dẫn chạy dự án

### 1. Chạy Backend (Port 4000)

```powershell
cd backend
npm.cmd install
npx.cmd prisma generate
npx.cmd prisma db push
npm.cmd run dev
```

*(Để dùng Google Calendar OAuth 2.0, điền `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` vào `backend/.env`.)*

### 2. Chạy Frontend (Port 5173)

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Mở trình duyệt tại `http://localhost:5173`, vào mục **Cài đặt** để kết nối `sv.nctu.edu.vn` và Google Calendar.

### 3. Chạy kiểm thử (Unit & Integration Tests)

```powershell
cd backend
npm.cmd test
```
