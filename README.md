# exam-project

Hệ thống quản lý thi trắc nghiệm trực tuyến – Nhóm 25, môn *Các công nghệ lập trình hiện đại* (core: **FastAPI**).

| Thành phần | Công nghệ |
| --- | --- |
| Backend | FastAPI, SQLAlchemy 2.0 async, Pydantic v2, PyJWT |
| CSDL | PostgreSQL 16 chạy trong Docker (backend và frontend chạy trực tiếp trên máy) |
| Frontend | React 18 + Vite |

Chạy kiểu này: **Docker chỉ chạy PostgreSQL**, còn backend (uvicorn) và frontend (Vite) chạy thẳng trên máy để dễ sửa code và debug.

## Tính năng

**Học sinh**

- Đăng ký / đăng nhập, xem và đổi mật khẩu
- Vào phòng thi bằng mã do giáo viên cấp
- Làm bài: đồng hồ đếm ngược do server đẩy qua WebSocket, tự lưu đáp án, cảnh báo rời trang, tự nộp khi hết giờ
- Bảng điều hướng câu hỏi, xem lại từng câu kèm đáp án đúng sau khi nộp
- Lịch sử làm bài và điểm

**Giáo viên**

- Kho câu hỏi: thêm / sửa / xoá / tìm kiếm, mỗi câu 2–6 đáp án với đúng 1 đáp án đúng
- Tạo đề thi: chọn câu hỏi từ kho, đặt điểm từng câu, đặt thời lượng và cửa sổ thi
- Công bố / sửa / xoá đề
- **Phòng thi**: tạo phòng cho một đề, gán sinh viên hoặc để sinh viên tự vào bằng mã, mở / đóng phòng, **đảo thứ tự câu hỏi riêng cho từng thí sinh**, xem danh sách thí sinh và trạng thái làm bài, bảng điểm + xuất CSV
- Bảng điểm theo đề, xuất CSV

**Admin** — như giáo viên, thêm quản lý người dùng (tạo, đổi vai trò, đặt lại mật khẩu, xoá).

## 1. Yêu cầu cài đặt

| Công cụ | Phiên bản | Kiểm tra |
| --- | --- | --- |
| Python | 3.12 trở lên | `python --version` |
| Node.js | 18 trở lên | `node --version` |
| Docker Desktop | bản mới, đang chạy | `docker --version` |

## 2. Chạy PostgreSQL bằng Docker

Từ thư mục gốc của repo:

```powershell
docker compose up -d db
docker compose ps          # cột STATUS của db phải là "healthy"
```

Chỉ khởi động service `db` (PostgreSQL 16, cổng `5432`, user/mật khẩu/CSDL đều là `exam`). Dữ liệu nằm trong volume `pgdata` nên không mất khi tắt container.

## 3. Chạy backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                # không bắt buộc, mặc định đã khớp Docker; macOS/Linux: cp .env.example .env
python -m app.seed 50                 # nạp 1 admin, 1 giáo viên, 50 sinh viên, 10 câu hỏi, 1 đề và 1 phòng thi (chỉ cần chạy 1 lần)
uvicorn app.main:app --reload --port 8000
```

- Swagger UI: http://localhost:8000/docs
- Kiểm tra nhanh: http://localhost:8000/health → `{"status":"ok"}`
- Backend kết nối PostgreSQL trong Docker tại `localhost:5432` (user, mật khẩu, database đều là `exam`). Bảng được tạo tự động khi server khởi động.

Nếu PowerShell báo không cho chạy script `Activate.ps1`, chạy một lần: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## 4. Chạy frontend (React + Vite)

Mở terminal thứ hai:

```powershell
cd frontend
npm install
npm run dev
```

Mở http://localhost:5173. Frontend gọi API tại `http://localhost:8000`; nếu backend chạy cổng khác, tạo `frontend/.env.local` với nội dung `VITE_API_URL=http://localhost:<cổng>`.

## 5. Tài khoản mẫu (chỉ dùng khi phát triển)

| Vai trò | Tên đăng nhập | Mật khẩu |
| --- | --- | --- |
| Admin | `admin01` | `Admin@123` |
| Giáo viên | `teacher01` | `Teacher@123` |
| Sinh viên | `student01` đến `student50` | `Student@123` |

### Thử nhanh luồng có phòng thi

1. Đăng nhập `teacher01` → menu **Kho câu hỏi**: thêm vài câu hỏi.
2. Menu **Đề thi** → *Tạo đề thi*: chọn câu hỏi, đặt thời lượng, lưu rồi bấm **Công bố**.
3. Menu **Phòng thi** → chọn đề vừa tạo → **Tạo phòng thi** (mã phòng hiện ra, ví dụ `PHONGSAM`), **Mở phòng**.
4. Đăng nhập `student01` → menu **Vào phòng thi** → nhập mã phòng → **Bắt đầu thi**.
5. Nộp bài → xem điểm và **Xem lại đáp án**. Quay lại tab giáo viên → mở phòng để xem bảng điểm.

Hai thí sinh khác nhau vào cùng một phòng sẽ thấy **thứ tự câu hỏi khác nhau**, nhưng tải lại trang (F5) thì thứ tự không đổi.

## 6. Kiểm thử

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest tests/unit tests/test_architecture.py -v   # nhanh, KHÔNG cần Docker
pytest -v                                         # chạy tất cả, gồm test tích hợp (cần PostgreSQL)
```

| Thư mục | Nội dung | Cần Docker |
| --- | --- | --- |
| `backend/tests/unit/` | Test quy tắc nghiệp vụ và use case bằng repository giả trong bộ nhớ | Không |
| `backend/tests/test_architecture.py` | Kiểm tra ranh giới tầng (domain không import FastAPI/SQLAlchemy...) | Không |
| `backend/tests/integration/` | Các ca T01–T32 gọi API thật qua `TestClient` | Có: `docker compose up -d db` |

Test tích hợp dùng database riêng `exam_test`, được xoá và tạo lại mỗi lần chạy, nên **không đụng vào dữ liệu thật** trong database `exam`.

## 7. Đo tải

Backend phải đang chạy và đã seed đủ sinh viên. Tắt giới hạn đăng nhập trong `backend/.env` trước khi đo (`RATE_LIMIT_ENABLED=false`) rồi khởi động lại uvicorn.

```powershell
cd backend
python -m bench.load_test io     --base http://localhost:8000 --n 200
python -m bench.load_test exam   --base http://localhost:8000 --users 100 --exam-id 1
python -m bench.load_test resume --base http://localhost:8000 --users 100 --repeat 20 --exam-id 1
python -m bench.load_test ws     --base http://localhost:8000 --users 100 --hold 15 --exam-id 1
```

Muốn đo 200 sinh viên thì seed lại với `docker compose down -v` (xoá CSDL) rồi `python -m app.seed 200`. So sánh bật/tắt cache: đổi `CACHE_ENABLED` trong `backend/.env`, khởi động lại uvicorn rồi chạy lại kịch bản `resume`.

Đếm kết nối PostgreSQL khi đang giữ WebSocket:

```powershell
docker compose exec db psql -U exam -d exam -c "SELECT state, count(*) FROM pg_stat_activity WHERE datname = 'exam' GROUP BY state;"
```

## 8. Biến môi trường (`backend/.env`)

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+asyncpg://exam:exam@localhost:5432/exam` | Chuỗi kết nối PostgreSQL (khớp `docker-compose.yml`) |
| `SECRET_KEY` | giá trị phát triển | Khoá ký JWT, đổi khi triển khai thật |
| `JWT_ALGORITHM` | `HS256` | Thuật toán ký token |
| `TOKEN_EXPIRE_MINUTES` | `120` | Thời hạn token |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Danh sách origin được phép gọi API |
| `CACHE_ENABLED`, `CACHE_TTL_SECONDS` | `true`, `60` | Bật/tắt và thời hạn cache đề |
| `RATE_LIMIT_ENABLED`, `LOGIN_RATE_LIMIT`, `LOGIN_RATE_WINDOW_SECONDS` | `true`, `10`, `60` | Giới hạn số lần đăng nhập mỗi IP |
| `DB_POOL_SIZE`, `DB_MAX_OVERFLOW` | `20`, `20` | Kích thước pool PostgreSQL |
| `EXPIRY_SCAN_SECONDS` | `5` | Chu kỳ quét bài quá hạn |
| `SUBMIT_GRACE_SECONDS` | `5` | Cửa sổ ân hạn cho phép lưu đáp án sau hạn |
| `EVIDENCE_DIR` | `evidence` | Thư mục lưu ảnh bằng chứng giám sát (đã nằm trong `.gitignore`) |
| `EVIDENCE_RETENTION_DAYS` | `30` | Ảnh bằng chứng quá số ngày này sẽ tự xoá |

## 8b. Giám sát chống gian lận

Giáo viên bật giám sát trong form tạo/sửa đề (mục "Giám sát chống gian lận"): bắt buộc camera, bắt buộc toàn màn hình
và số lần vi phạm tối đa trước khi **server tự nộp bài**. Thí sinh phải qua màn hình kiểm tra (đồng ý quy định, bật
camera, vào toàn màn hình) trước khi đồng hồ bắt đầu chạy.

| Vi phạm | Tính vào ngưỡng | Ghi chú |
| --- | --- | --- |
| Chuyển tab, cửa sổ mất focus, thoát toàn màn hình | Có | Chuyển tab kéo theo mất focus được gộp, chỉ tính một lần trong 2 giây |
| Không thấy khuôn mặt, nhiều khuôn mặt, mất camera | Có | Nhận diện chạy trong trình duyệt (MediaPipe), có ảnh chụp nhỏ làm bằng chứng |
| Sao chép/dán, chuột phải, phím in trang | Không | Chỉ ghi log để giáo viên xem lại |
| **Hành vi AI ghi nhận**: quay mặt đi, mắt nhìn sang bên, cúi nhìn xuống, bàn tay trong khung hình, tay đưa lên gần mặt | **Không bao giờ** | Không phải vi phạm: thí sinh chỉ nhận một thông báo nhẹ, giáo viên thấy nhãn "Hành vi AI ghi nhận" kèm ảnh chụp |

Giáo viên xem số vi phạm ở cột "Vi phạm" của bảng điểm, bấm vào để xem dòng thời gian và ảnh bằng chứng.

Hành vi AI dùng thêm mô hình FaceLandmarker (ánh mắt qua blendshape) và HandLandmarker (bàn tay), tải nền sau bộ đếm khuôn
mặt. Ngưỡng nằm ở `frontend/src/shared/lib/proctor/behaviorRules.js` (`BEHAVIOR_THRESHOLDS`) và **chưa được hiệu chỉnh
trên người dùng thật**: có thể báo thừa (ví dụ mắt nhìn xuống màn hình) hoặc bỏ sót, nên chỉ dùng để tham khảo.

Lưu ý quan trọng:
- Trang web **không thể chặn** thí sinh mở ứng dụng khác, chỉ **phát hiện** khi cửa sổ mất focus; cũng không phát hiện
  được điện thoại hay màn hình phụ. Kiểm tra ở client có thể bị né bằng DevTools nên server là nơi đếm và quyết định.
  Hệ thống hỗ trợ giáo viên, không thay thế việc giám sát và đánh giá của con người.
- Camera (`getUserMedia`) chỉ hoạt động trên **HTTPS** hoặc `localhost`.
- Mô hình nhận diện khuôn mặt và runtime WASM mặc định tải từ CDN (cần Internet). Muốn tự host, đặt
  `VITE_MEDIAPIPE_WASM_URL`, `VITE_MEDIAPIPE_MODEL_URL`, `VITE_MEDIAPIPE_FACE_LANDMARKER_URL` và
  `VITE_MEDIAPIPE_HAND_LANDMARKER_URL` trong `frontend/.env.local`. Không tải được mô hình thì thí
  sinh vẫn thi được (chỉ mất phần nhận diện khuôn mặt).
- Quyền riêng tư: không quay video, không ghi âm, không lưu đặc điểm khuôn mặt; chỉ ảnh chụp lúc vi phạm được gửi lên,
  giáo viên của đề (hoặc admin) mới xem được và tự xoá sau `EVIDENCE_RETENTION_DAYS`.

## 9. Lỗi thường gặp

| Hiện tượng | Cách xử lý |
| --- | --- |
| `connection refused` tới `localhost:5432` | Docker chưa chạy hoặc `db` chưa `healthy`: `docker compose up -d db` rồi `docker compose ps` |
| Cổng 5432 đang bị PostgreSQL khác chiếm | Tắt PostgreSQL cài trên máy, hoặc đổi cổng trong `docker-compose.yml` (`"5433:5432"`) và trong `DATABASE_URL` |
| `ModuleNotFoundError` khi chạy `python -m app.seed` | Chưa kích hoạt venv hoặc đang đứng sai thư mục: phải ở trong `backend/` |
| Seed in "CSDL đã có dữ liệu, bỏ qua" | Bình thường, dữ liệu đã nạp rồi. Muốn nạp lại: `docker compose down -v` rồi chạy lại từ bước 2 |
| Giao diện báo lỗi mạng / CORS | Backend chưa chạy ở cổng 8000, hoặc frontend chạy cổng khác 5173 (thêm origin vào `CORS_ORIGINS` trong `.env`) |
| Đăng nhập báo 429 | Quá 10 lần/phút; đợi 1 phút hoặc đặt `RATE_LIMIT_ENABLED=false` |
| Tạo phòng thi báo "Đề thi chưa được công bố" | Phải bấm **Công bố** trên đề trước khi tạo phòng |
| Bấm "Tạo phòng" không mở form | Chỉ tạo được phòng cho đề **đã công bố**; kiểm tra danh sách đề ở trang Phòng thi |
| Thí sinh vào phòng báo 403 | Phòng đã đóng, hoặc sinh viên không thuộc phòng và mã phòng sai |

Dọn dẹp: `docker compose down` (giữ dữ liệu) hoặc `docker compose down -v` (xoá cả dữ liệu).

## 10. Cấu trúc thư mục

```text
exam-project/
├─ docker-compose.yml        # chỉ chạy PostgreSQL
├─ backend/                  # FastAPI theo Clean Architecture
│  ├─ app/
│  │  ├─ domain/             # thực thể, quy tắc nghiệp vụ, port và repository (Python thuần)
│  │  ├─ application/        # use case (đăng nhập, bắt đầu thi, chấm điểm, phòng thi, ...)
│  │  ├─ infrastructure/     # PostgreSQL (SQLAlchemy), scrypt, JWT, cache, cấu hình
│  │  ├─ presentation/api/   # router mỏng, schema Pydantic, dependencies, WebSocket
│  │  ├─ main.py             # create_app()
│  │  └─ seed.py             # python -m app.seed
│  ├─ tests/ (unit, integration, test_architecture.py)
│  └─ bench/                 # kịch bản đo tải
├─ frontend/                 # React + Vite + React Router
│  └─ src/
│     ├─ app/                # App, route, ProtectedRoute, AppLayout (menu theo vai trò)
│     ├─ pages/              # trang mỏng, chỉ ghép feature và component dùng chung
│     ├─ features/           # auth, exams, questions, rooms, attempts, results
│     └─ shared/             # httpClient, hooks, ui (Button, Card, DataTable, Modal, Toast, ...), styles
└─ docs/                     # Báo cáo Nhóm 25 (Bao-cao-Nhom25-FastAPI.docx)
```

Quy tắc phụ thuộc: backend `presentation → application → domain` và `infrastructure → domain` (domain không import tầng nào); frontend `pages → features → shared`. Backend có test tự động bảo vệ ranh giới này (`tests/test_architecture.py`).

## 11. Vài quyết định thiết kế đáng lưu ý

- **Đảo câu hỏi theo phòng thi**: hạt giống đảo chỉ phụ thuộc `(phòng, thí sinh)` (`rules.shuffle_seed`), không lưu vào CSDL. Nhờ vậy tải lại bài cho ra đúng thứ tự cũ, và xem lại bài cũng khớp với thứ tự đã làm.
- **Thứ tự câu hỏi lấy từ chính bài làm** chứ không từ tham số request, nên vào phòng rồi F5 (đi qua endpoint của đề) vẫn ra cùng thứ tự.
- **Đóng phòng không khoá người đang thi**: ai đã có bài làm vẫn vào lại được để nộp tới hạn; chỉ thí sinh chưa bắt đầu mới bị chặn.
- **Đề đã có bài làm thì không đổi được danh sách câu hỏi** (điểm từng câu đã chốt), còn đề chưa ai làm thì sửa tự do.
- **Vòng quét nền thu bài quá hạn** (`EXPIRY_SCAN_SECONDS`) phòng trường hợp thí sinh đóng trình duyệt giữa chừng.

Báo cáo đầy đủ: `docs/Bao-cao-Nhom25-FastAPI.docx`.
