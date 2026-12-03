# NoteLog

Ứng dụng ghi chú dạng nhật ký (log-style) tối giản, tốc độ cao dưới dạng **PWA**, hỗ trợ đồng bộ đa thiết bị và hoạt động ngoại tuyến (offline-first).

## Tính năng chính

- **Tổ chức theo Tab**: Mỗi công việc/dự án là một tab riêng; hỗ trợ tạo, đổi tên, chọn màu nhãn, kéo-thả sắp xếp (Fractional Indexing), lưu trữ và xoá (soft delete).
- **Nhật ký Entries**: Khung nhập ở đáy (`Enter` gửi, `Shift + Enter` xuống dòng), hỗ trợ Markdown (GFM), nhóm theo ngày, hiển thị thời gian tương đối & tuyệt đối, sửa (gắn nhãn `(đã sửa)`), ghim lên đầu trang và xoá.
- **Tìm kiếm tiếng Việt mạnh mẽ (`Ctrl/Cmd + K`)**:
  - Tìm tức thì phía client bằng **MiniSearch** (cập nhật tăng dần từ Dexie, debounce 150ms), hỗ trợ **không dấu** (`cong viec` khớp `công việc`) và gõ gần đúng (fuzzy).
  - Fallback tìm kiếm trên Postgres (`unaccent` + `pg_trgm` + `tsvector` GIN) qua RPC `search_entries`.
  - Bộ lọc theo tab, khoảng ngày và chỉ ghi chú đã ghim.
- **Đồng bộ & Offline**:
  - IndexedDB (**Dexie.js**) làm nguồn dữ liệu duy nhất cho UI, kèm hàng đợi `outbox` tự đồng bộ khi có mạng.
  - Xung đột **Last-Write-Wins (LWW)** theo `updated_at`.
  - **Supabase Realtime** đồng bộ tức thì giữa máy tính và điện thoại.
- **PWA & Tiện ích**: Cài đặt lên màn hình chính (offline app shell), Dark/Light mode, xuất dữ liệu theo tab hoặc toàn bộ ra **Markdown (`.md`)** và **JSON (`.json`)**.

---

## 1. Cấu hình Supabase

### Bước 1: Chạy SQL Migration
1. Đăng nhập [Supabase Dashboard](https://supabase.com/dashboard) và mở project của bạn.
2. Vào **SQL Editor → New query**.
3. Dán toàn bộ nội dung file [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) và bấm **Run**.
   *(Nếu bạn đã chạy bản `001_init.sql` cũ trước đây, hãy chạy thêm [`supabase/migrations/003_grant_permissions.sql`](supabase/migrations/003_grant_permissions.sql) để đảm bảo có cột `edited_at` và quyền `GRANT` cho role `authenticated`).*

### Bước 2: Cấu hình Authentication
1. Vào **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:5173` (khi deploy production, đổi sang domain thật của bạn).
   - **Redirect URLs**: thêm `http://localhost:5173/**` và `https://<domain-deploy>/**`.
2. Vào **Authentication → Providers → Email**:
   - Khi phát triển local, bạn có thể tạm tắt **Confirm email** để đăng ký xong vào app ngay.

---

## 2. Chạy trên máy cá nhân (Local)

1. Tạo file `.env.local` ở thư mục gốc (không commit file này lên Git):
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```
2. Cài đặt dependencies:
   ```bash
   npm install
   ```
3. (Tuỳ chọn) Tạo lại bộ icon PWA từ `public/favicon.svg`:
   ```bash
   npm run generate:icons
   ```
4. Chạy dev server:
   ```bash
   npm run dev
   ```
   Mở trình duyệt tại `http://localhost:5173`.

---

## 3. Kiểm tra & Build

```bash
# Chạy unit tests (Vitest)
npm test

# Kiểm tra ESLint
npm run lint

# Kiểm tra TypeScript & build production ra thư mục dist/
npm run build

# Xem thử bản build production (kèm Service Worker PWA)
npm run preview
```

---

## 4. Deploy lên Cloudflare Pages hoặc Vercel (Miễn phí)

### Cách A: Cloudflare Pages
1. Đẩy mã nguồn lên GitHub/GitLab (đảm bảo `.env.local` không được commit).
2. Vào **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Cấu hình build:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Trong **Settings → Environment variables**, thêm 2 biến (cho cả Production & Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Deploy và cập nhật domain `https://<ten-du-an>.pages.dev` vào **Supabase → Authentication → URL Configuration**.

### Cách B: Vercel
1. Import repository tại [vercel.com/new](https://vercel.com/new).
2. Vercel tự nhận diện **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
3. Thêm 2 Environment Variables: `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`.
4. Deploy và cập nhật domain `https://<ten-du-an>.vercel.app` vào **Supabase → Authentication → URL Configuration**.

---

## 5. Cài đặt PWA trên điện thoại / máy tính
- **Android (Chrome)**: Mở URL đã deploy → bấm menu `⋮` → **Cài đặt ứng dụng** / **Thêm vào màn hình chính**.
- **iOS (Safari)**: Mở URL bằng Safari → bấm nút **Chia sẻ (Share)** → **Thêm vào MH chính (Add to Home Screen)**.
- **Desktop (Chrome / Edge)**: Bấm biểu tượng **Cài đặt (Install)** ở cuối thanh địa chỉ.
