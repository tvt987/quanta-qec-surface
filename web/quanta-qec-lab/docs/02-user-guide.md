# 02 // Hướng Dẫn Sử Dụng — Interactive User Guide

> Tài liệu hướng dẫn thao tác từng bước trên **Quanta QEC Surface v4.0**: từ điều khiển sân khấu 3D tủ lạnh `15 mK`, cánh tay dò đọc vi sóng **Cryo Microwave Probe & RF Gimbal**, vòng phát từ thông sửa lỗi **QEC Flux Stabilizer Emitter**, bơm lỗi trên mã bề mặt xoay `[[25, 1, 5]]`, phân tích hệ số nén **Willow Lambda**, cho đến xuất mạch **Google Stim**.

---

## 1. Khởi Động Nhanh & Thanh Chỉ Số Trực Tuyến / Quick Start & Header KPIs

Ngay khi tải trang, ứng dụng tự động khởi tạo kịch bản trình diễn chuẩn:
- **Mã bề mặt xoay (Rotated Surface Code)**: `[[25, 1, 5]]` (`d = 5`, `25` qubit dữ liệu + `24` bộ ổn định X/Z ancilla = `49` qubit vật lý).
- **Tỷ lệ lỗi vật lý mặc định**: `p = 0.40%` (`0.004`), nằm dưới ngưỡng `p_th = 1.0%`, tương ứng hệ số nén lỗi **Willow Lambda = 2.50x**.
- **Hạt giống tất định (Seed)**: `#3366` (tạo sẵn `2` lỗi `X` + `1` lỗi `Z`, kích hoạt `5` hội chứng defect và `3` chuỗi khôi phục MWPM sạch `0` hội chứng dư).

Trên thanh tiêu đề **Oxford Cryo-Gold Header Bar** (từ trái sang phải):
1. **KPI Strip (4 chỉ số thời gian thực)**:
   - `SURFACE CODE`: hiển thị tham số mã hiện hành `[[d^2, 1, d]]`.
   - `WILLOW LAMBDA`: hệ số nén lỗi `Lambda = p_th / p` (ví dụ `2.50x` tại `p = 0.40%`).
   - `15mK MXC LOAD`: tải nhiệt hiện tại ở buồng trộn `15 mK` (chuyển sang màu đỏ hồng nếu vượt trần `25.0 uW`).
   - `T1/T2 FIDELITY`: độ tin cậy trung bình chu kỳ QEC theo mô hình Lindblad của Nielsen.
2. **Nút `Docs & Tech` (`Tài Liệu`)**: Mở trình đọc tài liệu kỹ thuật 4 chương ngay trong ứng dụng và tự động tạm dừng WebGL nền (`tvt:pause-bg-webgl`) để tiết kiệm 100% GPU khi đọc.
3. **Nút `Keys ?` (`Phím ?`)**: Bật/tắt bảng phím tắt điều khiển nhanh.
4. **Bộ chuyển đổi `EN | VI`**: Đổi tức thì toàn bộ giao diện và nhãn kỹ thuật giữa Tiếng Anh và Tiếng Việt.

---

## 2. Điều Khiển Sân Khấu 3D & Đèn Chùm 5 Tầng / 3D Stage Controls

### Góc Máy Ảnh (Camera Presets — góc trên bên trái khung 3D)
| Preset (EN / VI) | Mục Đích Quan Sát / What You Inspect |
| :--- | :--- |
| **Cryo Hero / Góc Chính** | Toàn cảnh đèn chùm 5 tầng `50K -> 15mK`, chip Transmon Sapphire, cánh tay dò **Cryo Microwave Probe**, vòng **QEC Flux Stabilizer Emitter**, trạm Console OLED và tháp quang học. |
| **Lattice Macro / Cận Lưới** | Phóng cận trực tiếp bề mặt chip Sapphire `[[d^2, 1, d]]` để nhấp chọn từng qubit Transmon và quan sát đường nối MWPM. |
| **5-Stage Full / Đèn 5 Tầng** | Góc nhìn rộng toàn bộ kết cấu 5 tầng đồng mạ vàng 24K OFHC, 3 đầu nén xung titanium và 48 bó cáp đồng trục NbTi. |
| **15mK Mixing / Buồng 15mK** | Cận cảnh buồng trộn Mixing Chamber `15 mK`, cánh tay treo vàng và giao diện đệm PCB 8 cạnh quanh chip QPU. |

### Chiếu Sáng, Mặt Cắt & Điều Hướng Chuột (Lighting, Cutaway & Navigation)
- **Đổi ánh sáng (`Cryo Gold` / `Night Violet`)**: Chuyển đổi tức thì giữa hai môi trường PMREM IBL dựng sẵn (`AtelierSoftboxPMREM` ấm vàng phòng Lab Oxford và `ObsidianLabPMREM` tím lượng tử tương phản cao).
- **Mặt cắt lá chắn bức xạ (`Cutaway: Open / Slice / Shield`)**: Xoay vòng 3 trạng thái của lớp vỏ chắn nhiệt bên ngoài: mở hoàn toàn (`Open`), cắt lát mặt phẳng GLSL lộ kết cấu bên trong (`Slice`), hoặc đóng kín lá chắn (`Shield`).
- **Thao tác chuột an toàn cuộn trang**:
  - **Kéo chuột trái** trên khung 3D để xoay quỹ đạo camera.
  - **Giữ `Ctrl` + Cuộn chuột** hoặc bấm nút **`+` / `-`** để thu phóng (cuộn chuột bình thường luôn cuộn trang mượt mà, không bị kẹt trong canvas).
  - Bấm **`Reset` (`Đặt Lại`)** để đưa camera về góc mặc định, hoặc **`Pause / Play` (`Dừng / Chạy`)** để đóng băng chuyển động xung vi sóng.

---

## 3. Đạo Diễn Phần Cứng Siêu Lạnh 4 Pha / Cryogenic Hardware Choreography (`LIVE CRYO`)

Ở thanh dock phía dưới sân khấu 3D, bạn có thể để chế độ **`Auto: On`** (tự động chuyển pha sau mỗi `7.5` giây), bấm **`Tour`** để chạy hành trình máy quay 4 chặng (**Cryo Microwave Probe & RF Gimbal -> Surface-Code Error-Correction Emitter -> 5-Stage Dilution Thermal Cascade -> Full 15 mK Dilution Chandelier**), hoặc nhấp thủ công vào từng pha trong 4 giai đoạn vận hành phần cứng lượng tử:

| Pha / Phase | Thông Số Trực Tuyến | Diễn Biến 3D Của Cánh Tay Probe, Vòng Flux & Đèn Chùm 15 mK |
| :--- | :--- | :--- |
| **1. `Dilution Stages` (Tầng Pha Loãng)** | `15.0 mK` · `4.82 GHz` · `NOMINAL` | Màn sương Heli-3 xanh lạnh và `24` hạt băng bao phủ 5 tầng tủ lạnh (`50K -> 15mK`). Cánh tay **Cryo Microwave Probe** giữ vị trí hiệu chuẩn nhiệt (`thermal-calibrate`) và vòng Flux giữ quỹ đạo chờ. |
| **2. `Cryo RF Probe` (Đầu Dò Vi Sóng)** | `15.3 mK` · `5.24 GHz` · `DRIVING` | Cánh tay đồng mạ vàng **Cryo Microwave Probe & RF Gimbal** hạ dọc trục Z ngay cạnh buồng trộn `15 mK`, khóa mục tiêu và phóng chùm xung vi sóng `5.24 GHz` kèm `5` vòng sóng định hướng vào ancilla X/Z (`ancilla-readout`), đồng thời `18` gói xung RF lao dọc `48` bó cáp NbTi. |
| **3. `QEC Emitter` (Vòng Sửa Lỗi)** | `15.6 mK` · `5.18 GHz` · `DECODING` | `3` cụm phát trên vòng **Surface-Code Error-Correction Emitter** tăng tốc quay và bắn chùm tia từ thông `cyan/gold` trực tiếp vào các qubit lỗi `Pauli X/Z` màu đỏ để triệt tiêu lỗi (`fault-heal-fire`), kết hợp `6` con thoi **Quantum Bus Shuttles** và cung khôi phục MWPM. |
| **4. `15 mK Chandelier` (Đèn Chùm 15 mK)** | `15.0 mK` · `5.00 GHz` · `LOCKED` | Triệt tiêu hoàn toàn bất thường (`0` hội chứng dư), toàn bộ hệ đèn chùm `15 mK`, vương miện khóa lục bảo (`Logical Lock Crown`), `6` con thoi bus và trạm Console OLED chuyển sang trạng thái khóa cân bằng logic (`equilibrium-lock`). |

---

## 4. Quy Trình Bơm Lỗi & Giải Mã MWPM Trên Lưới `[[25, 1, 5]]` / Fault & MWPM Workflow

Sử dụng bảng điều khiển bên phải (**QPU FAULT & MWPM CONTROL**):

1. **Bước 1 — Chọn khoảng cách mã (`CODE DISTANCE`)**:
   - Nhấp chọn `3`, `5` (mặc định `[[25, 1, 5]]`), `7`, `9`, hoặc `11` (`[[121, 1, 11]]`). Hệ thống tự động chọn hạt giống có lỗi để minh họa ngay lập tức.
2. **Bước 2 — Bơm lỗi thủ công hoặc theo nhiễu cổng**:
   - **Thủ công trên 3D**: Chọn loại cổng lỗi `Pauli X` (lỗi lật bit — kích hoạt Z-stabilizer), `Pauli Z` (lỗi lật pha — kích hoạt X-stabilizer), hoặc `Pauli Y` (bơm đồng thời cả `X` và `Z`) rồi nhấp trực tiếp lên bất kỳ khối Transmon nào trên chip Sapphire. Thanh trạng thái đáy sẽ báo chính xác tọa độ `Q{id} (r,c)`.
   - **Tự động theo tỷ lệ nhiễu `p`**: Kéo thanh trượt `GATE NOISE (p)` từ `0.05%` đến `2.00%`, sau đó bấm **`Inject Noise` (`Bơm Nhiễu`)** hoặc **`Next +1` (`Tiếp +1`)** để bước sang hạt giống `Mulberry32` kế tiếp.
   - Bấm **`Clear` (`Xóa Lưới`)** để đưa toàn bộ lưới về trạng thái cơ bản (`GROUND STATE`).
3. **Bước 3 — Chạy Bộ Giải Mã MWPM (`Run MWPM` / `Giải Mã`)**:
   - Quan sát biểu ngữ trạng thái đổi từ `SYNDROME ACTIVE — RUN MWPM` sang:
     - `LOGICAL PASS — 0 RESIDUAL` (xanh lục bảo): chuỗi sửa lỗi khớp đúng lớp đồng điều, không gây lỗi logic `X_L` hay `Z_L`.
     - `LOGICAL ERROR — CHAIN > t` (đỏ hồng): số lỗi vượt quá khả năng sửa tối đa `t = (d - 1) / 2` của mã (ví dụ `> 2` lỗi liên tiếp dọc một trục trên `d = 5`), tạo ra lỗi logic dù hội chứng dư bằng `0`.
   - Kiểm tra chi tiết từng cặp ghép nối trong bảng **MWPM MATCHING LEDGER**: loại toán tử (`X`/`Z`), cặp hội chứng (hoặc nối biên `B:`), trọng số Manhattan (`WT`) và danh sách qubit được khôi phục (`Q0, Q1...`).

---

## 5. Khám Phá 4 Module Phân Tích Chuyên Sâu / Deep Cryogenic Workbench

Cuộn xuống phần **DEEP CRYOGENIC & FAULT-TOLERANT WORKBENCH** bên dưới sân khấu 3D (hoặc nhấn phím tắt `1`, `2`, `3`, `4`):

### Tab 1 — `Threshold & T1/T2` (Ngưỡng Willow Lambda & Suy Giảm Transmon)
- Kéo thanh trượt **Physical Error Probe (`p`)** để quan sát vùng hoạt động (`BELOW THRESHOLD`, `AT THRESHOLD`, `ABOVE THRESHOLD`) và giá trị **Willow Lambda = p_th / p** so sánh với mốc tham chiếu `2.14x` của chip Google Willow.
- Đọc đồ thị **Log-Log Threshold Curves (`d = 3..11`)** và bảng khuyến nghị khoảng cách mã tối thiểu để đạt các mốc chịu lỗi công nghiệp `10^-6`, `10^-9`, `10^-12`.
- Điều chỉnh **Relaxation `T1`** (`us`), **Dephasing `T2`** (`us`) và **QEC Cycle Time** (`ns`) để xem độ tin cậy trung bình chu kỳ (`AVG CYCLE FIDELITY`), độ tin cậy quá trình (`PROCESS FIDELITY`) và tỷ lệ lỗi hiệu dụng `p_cycle`, đồng thời xem bảng chi phí `2d^2 - 1` qubit vật lý cho cụm `100` qubit logic.

### Tab 2 — `5-Stage Cryostat` (Ngân Sách Nhiệt Tủ Lạnh 15 mK)
- Điều chỉnh tổng số **Physical Qubits (`100 -> 10,000`)**, chọn hệ số ghép kênh **Readout MUX (`4:1`, `8:1`, `16:1`)** và chuyển đổi 3 kiến trúc nối dây:
  - `NbTi Coax`: đạt giới hạn 1 tủ lạnh quanh `~1,130` qubit (MUX `8:1`).
  - `Cryo-CMOS`: chuyển công suất điều khiển lên tầng `4K` để mở rộng sức chứa tầng `15 mK`.
  - `Photonic`: thay cáp kim loại bằng sợi quang siêu thấp nhiệt, mở rộng tới `~4,700+` qubit/tủ.
- Quan sát tháp 5 tầng (`50K`, `4K`, `800mK`, `100mK`, `15mK`) với màu cảnh báo `NOMINAL` / `WARNING` / `OVERLOAD` và đường cong tải nhiệt cắt trần `25 uW MXC Ceiling`.

### Tab 3 — `Monte-Carlo & Compare` (Mô Phỏng Lô 32 Mẫu & So Sánh Khoảng Cách)
- Bấm **`Next Batch (+32)`** để chạy lô `32` mẫu lỗi tất định liên tiếp ở cấu hình `(d, p)` hiện tại, thống kê số lần lỗi logic, tỷ lệ thành công, số hội chứng trung bình và kiểm chứng `0` hội chứng dư.
- Bấm nút **`Load 3D` (`Nạp 3D`)** trên bất kỳ dòng mẫu nào để nạp nguyên hạt giống đó lên chip 3D ở góc nhìn `Lattice Macro` và kiểm tra trực quan chuỗi MWPM.
- Đối chiếu bảng **3-Distance Fault-Tolerant Comparator** về số qubit/logic, `p_L`, số chu kỳ sống trung bình và số tủ lạnh cần cho `100` qubit logic.

### Tab 4 — `Stim & A4 Export` (Xuất Mạch Google Stim & In Hồ Sơ A4)
- Chọn `CODE DISTANCE` (`3..11`), `SYNDROME ROUNDS` (`1..25`), `BASIS` (`Z` hoặc `X`) và mức nhiễu `p`.
- Bấm **`Copy Stim`**, **`Download .stim`** để tải mạch chuẩn chạy trực tiếp trong Google Stim / PyMatching, **`Export JSON`** để lưu hồ sơ kiểm toán JSON, hoặc **`PRINT A4 DOSSIER`** để in báo cáo trắng sạch định dạng A4.

---

## 6. Bảng Phím Tắt Nhanh / Studio Keyboard Shortcuts

| Phím / Key | Chức Năng / Action |
| :--- | :--- |
| `1`, `2`, `3`, `4` | Chuyển nhanh giữa 4 module trong Deep Workbench (`Threshold`, `Cryostat`, `Monte-Carlo`, `Stim`). |
| `Space` | Tạm dừng / Tiếp tục chuyển động 3D và chu kỳ thí nghiệm tự động. |
| `R` | Đặt lại góc máy ảnh 3D về chế độ `Cryo Hero`. |
| `L` | Chuyển đổi nhanh ngôn ngữ giao diện `EN <-> VI`. |
| `?` | Mở / Đóng hộp thoại phím tắt. |
| `Esc` | Đóng hộp thoại phím tắt hoặc trình đọc tài liệu `Docs & Tech`. |
