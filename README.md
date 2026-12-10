# Chũ Farm

Cửa hàng nông sản vùng Chũ, viết bằng React/Tailwind và FastAPI. MySQL là cơ sở dữ liệu khi triển khai. SQLite dùng để kiểm thử và chạy thử trên máy cá nhân.

## Chạy thử trong VS Code trên Windows

Mở cả thư mục `chu-farm` rồi mở hai cửa sổ Terminal. Cần Python 3.11 và Node.js 22.13 trở lên.

Terminal backend, chạy từ thư mục dự án:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:PYTHONUTF8 = '1'
$env:DB_DRIVER = 'sqlite'
$env:DEMO_QR = 'true'
.\.venv\Scripts\python.exe -m chufarm seed --demo
.\.venv\Scripts\python.exe -m uvicorn chufarm.main:create_app --factory --host 127.0.0.1 --port 3001
```

Terminal frontend, chạy từ thư mục dự án:

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Mở [Chũ Farm trên máy](http://localhost:5173) hoặc xem [tài liệu API](http://127.0.0.1:3001/docs). Vite đưa các yêu cầu `/api` tới backend cổng 3001.

| Vai trò | Email chạy thử | Mật khẩu chạy thử |
|---|---|---|
| Khách | `khach@chufarm.example` | `ChufarmDemo2026!` |
| Quản trị | `admin@chufarm.example` | `ChufarmAdminDemo2026!` |

Dữ liệu được ghi vào `backend/.data/chufarm.sqlite`. Lệnh seed có thể chạy lại mà không ghi đè giá và tồn kho đã cập nhật. Hình ảnh, nguồn gốc và sản phẩm là dữ liệu minh họa. QR mô phỏng không chuyển được tiền.

## Sáu chức năng

1. **Tra cứu** theo tên, danh mục và nguồn gốc. Mỗi sản phẩm có đơn vị bán, gram quy đổi, giá và lượng có thể đặt.
2. **Trợ lý** dùng PyVi và `MultinomialNB` của scikit-learn. Mẫu huấn luyện theo nhóm câu hỏi được lưu trong `backend/chufarm/assistant.py`. Backend giữ ngữ cảnh qua nhiều lượt, hỏi dữ liệu thiếu, tính định lượng bằng dữ liệu sản phẩm hiện tại và trả về các đề xuất còn tồn. Ví dụ: hỏi “Tính lượng mì Chũ”, lần lượt trả lời “5 người”, “7 ngày”, “1 bữa mỗi ngày”, rồi thêm 7 gói 500 g vào giỏ.
3. **Giỏ hàng** lưu trên trình duyệt. Kiểm tra tồn khi thêm hoặc đổi số lượng và xác thực lại khi gửi đơn.
4. **Đặt hàng** bằng COD hoặc QR đã cấu hình. Khách xem được đơn của mình, hủy đơn chưa thanh toán đang chờ duyệt và đánh giá sản phẩm sau giao hàng.
5. **Quản lý nông sản** cho tài khoản admin. Ngừng bán giữ lại lịch sử đơn. Màn hình hiển thị tồn thực, số lượng đang giữ và số có thể bán.
6. **Xử lý đơn** trong giao dịch cơ sở dữ liệu. Tạo đơn đặt giữ hàng. Duyệt đơn trừ tồn thực và giải phóng phần giữ. Hủy đơn đang chờ chỉ giải phóng phần giữ. Hủy đơn đã duyệt, chưa giao, hoàn lại tồn. Nếu đã thanh toán QR, admin đối soát và hoàn tiền ngoài hệ thống trước khi ghi nhận hủy.

Giá, tên, đơn vị và gram trong từng dòng đơn được chụp tại lúc đặt. Các yêu cầu lặp có cùng mã đặt hàng và nội dung trả lại đơn cũ. Gemini là tùy chọn cho câu dẫn tư vấn. Trợ lý lấy kết quả định lượng và giá trực tiếp từ dữ liệu Chũ Farm.

## Chạy với MySQL

Tạo cơ sở dữ liệu MySQL 8.4 có bảng mã `utf8mb4` và tài khoản dành riêng cho ứng dụng. Trong `backend`, sao chép `.env.example` thành `.env`. Điền thông tin kết nối MySQL, hoặc đặt `DATABASE_URL`. Dùng `MYSQL_SSL_CA_FILE` nếu nhà cung cấp yêu cầu CA. Tạo bí mật JWT riêng, ví dụ `python -c "import secrets; print(secrets.token_urlsafe(48))"`.

Mở Terminal mới để biến `DB_DRIVER=sqlite` của phiên thử nghiệm không lấn cấu hình. Chạy `python -m chufarm init` để tạo bảng, `python -m chufarm admin` để nhập tài khoản quản trị, rồi khởi chạy Uvicorn như trên. Dùng `python -m chufarm seed` nếu muốn thêm dữ liệu minh họa vào MySQL.

## Triển khai máy chủ và tên miền riêng

1. Chuẩn bị máy chủ có Docker Compose và một tên miền do bạn quản lý. `chufarm.vn` là tên gợi ý, tình trạng đăng ký chưa được tra cứu. [Tra cứu tên miền .vn tại VNNIC](https://whois.vnnic.vn/).
2. Trong thư mục gốc dự án trên máy chủ, sao chép `.env.example` thành `.env`. Điền `SITE_DOMAIN`, `FRONTEND_ORIGIN=https://tên-miền-đã-chọn`, mật khẩu cho MySQL và `JWT_SECRET`. Khóa `GEMINI_API_KEY` chỉ đặt ở backend, có thể để trống. Điền `BANK_BIN`, `BANK_ACCOUNT` và `BANK_ACCOUNT_NAME` để bật QR thật.
3. Trỏ bản ghi DNS A của tên miền về IPv4 của máy chủ. Chỉ thêm AAAA khi IPv6 hoạt động. Cho phép lưu lượng TCP cổng 80 và 443 vào máy chủ. Caddy tự cấp và gia hạn HTTPS sau khi DNS và kết nối công khai hoạt động. [Hướng dẫn HTTPS của Caddy](https://caddyserver.com/docs/quick-starts/https).
4. Chạy `docker compose up -d --build`. Compose khởi động MySQL, FastAPI và Caddy. Caddy phục vụ giao diện và chuyển `/api` vào backend. Cổng MySQL và FastAPI nằm trong mạng nội bộ của Compose.
5. Chạy `docker compose exec backend python -m chufarm admin` để tạo tài khoản quản trị. Dùng các danh mục có sẵn để nhập sản phẩm thật, hoặc chạy `docker compose exec backend python -m chufarm seed` để thêm hàng mẫu. Kiểm tra `https://tên-miền/api/health` và thực hiện một đơn COD thử. Muốn thử QR thật, đối chiếu mã người nhận, tài khoản, số tiền và nội dung với ngân hàng trước khi mở bán.

## Kiểm thử

Từ `backend`, chạy `python -m unittest discover -s tests -v` với Python trong môi trường đã cài thư viện. Bộ kiểm thử tạo SQLite riêng. Các kịch bản gồm phân quyền admin, quyền sở hữu đơn, tìm kiếm và quản lý sản phẩm, hỏi nhiều lượt, giới hạn ngân sách, giữ hàng đồng thời, duyệt/hủy lặp, QR mô phỏng và đánh giá sau giao.

Để chạy cùng bộ kiểm thử với MySQL, đặt `TEST_DATABASE_URL` trỏ tới cơ sở dữ liệu thử nghiệm riêng, đang trống, có tên `chufarm_test`. Kiểm thử tạo bảng và để lại dữ liệu để có thể kiểm tra sau khi chạy.

Từ `frontend`, chạy `npm.cmd run build`. Mục tiêu phản hồi chatbot dưới 3 giây được đo từ lúc gửi đến lúc hiển thị. Kiểm thử API dùng thời gian phản hồi cục bộ. Khi triển khai, đo lại qua trình duyệt trên mạng người dùng.
