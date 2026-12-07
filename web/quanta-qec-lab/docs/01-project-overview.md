# 01 // Tổng Quan Dự Án — Project Overview

> **Quanta QEC Surface v4.0** — Nền tảng mô phỏng Sửa Lỗi Lượng Tử Mã Bề Mặt Xoay (`Rotated Planar Surface Code [[d^2, 1, d]]`), Bộ Giải Mã `MWPM` Tất Định & Tủ Lạnh Pha Loãng Siêu Lạnh 5 Tầng `15 mK`.
>
> **English Summary**: Full-stack quantum error correction (QEC) engineering workbench combining a Python 3.12 FastAPI decoder & cryogenic physics service with an interactive React 18 + Three.js WebGL2 3D Living Laboratory and deterministic TypeScript parity twin.

---

## 1. Bài Toán Thực Tế Trong Kỹ Thuật Phần Cứng Lượng Tử / Real-World Domain Problem

### Tiếng Việt
Xây dựng máy tính lượng tử chịu lỗi (Fault-Tolerant Quantum Computer — FTQC) dựa trên qubit siêu dẫn Transmon đối mặt đồng thời với **hai bức tường vật lý khắc nghiệt** khi mở rộng quy mô từ `100` lên `10,000` qubit vật lý:

1. **Bức tường ngưỡng lỗi và chi phí mã sửa lỗi (QEC Threshold & Overhead Wall)**:
   - Qubit siêu dẫn chịu suy giảm thời gian sống `T1` (relaxation), mất pha `T2` (dephasing) và lỗi cổng hai qubit (`p`). Để lỗi logic `p_L` giảm theo cấp số mũ khi tăng khoảng cách mã `d`, hệ thống bắt buộc vận hành dưới ngưỡng `p < p_th = 1.0%` và đạt hệ số nén lỗi Willow `Lambda = p_th / p > 1`.
   - Ngay cả khi sử dụng **Mã Bề Mặt Xoay (`Rotated Planar Surface Code [[d^2, 1, d]]`)** tối ưu gấp đôi so với mã không xoay, mỗi qubit logic khoảng cách `d` vẫn đòi hỏi `2d^2 - 1` qubit vật lý (`d^2` qubit dữ liệu và `d^2 - 1` qubit phụ trợ ancilla). Ở mức `d = 5` (`[[25, 1, 5]]`), cần `49` qubit vật lý cho `1` qubit logic; ở `d = 11` (`[[121, 1, 11]]`), cần tới `241` qubit vật lý.
2. **Bức tường công suất làm lạnh tại buồng trộn 15 mK (15 mK Cryogenic Thermal Wall)**:
   - Các tủ lạnh pha loãng hạng Bluefors XLD1000 chỉ có công suất làm lạnh xấp xỉ `25 uW` ở tầng Mixing Chamber `15 mK`, dù tầng `4K` đạt `1.8 W` và tầng `800 mK` đạt `40 mW`.
   - Với cáp đồng trục NbTi truyền thống (`standard_coax`, ghép kênh readout `8:1`), tải nhiệt dẫn truyền thụ động, suy hao tín hiệu điều khiển XY/Z và đường đọc hội chứng sẽ chạm trần `25 uW` quanh ngưỡng `~1,130` qubit vật lý. Vượt ngưỡng này, nhiệt độ cân bằng `T_mxc` tăng theo quy luật `T_mxc = sqrt(Q_load / alpha)`, làm bùng nổ mật độ photon nhiệt Bose-Einstein ở `5 GHz` và phá hủy độ tin cậy cổng.

### English
Scaling superconducting transmon quantum processors from `100` to `10,000` physical qubits requires co-designing **quantum error correction decoders** alongside **cryogenic thermal budgets**:

1. **Below-Threshold Error Suppression**: Physical gate error rates must stay below the planar surface code threshold `p_th = 1.0%` so that increasing odd code distance `d in {3, 5, 7, 9, 11}` suppresses logical error rate according to `p_L(p, d) = min(0.5, 0.1 * (p / p_th)^((d + 1) / 2))` with Google Willow-style suppression factor `Lambda = p_L(d) / p_L(d + 2) = p_th / p`.
2. **15 mK Dilution Refrigerator Bottleneck**: Every qubit requires microwave drive lines and multiplexed readout lines spanning five thermal stages (`50K -> 4K -> 800mK -> 100mK -> 15mK`). Once the `15 mK` Mixing Chamber exceeds `25.0 uW`, equilibrium temperature climbs quadratically, elevating thermal photon occupation and degrading transmon `T1/T2` coherence.

---

## 2. Mục Tiêu Hệ Thống & Nguyên Lý Song Sinh Tất Định / System Goals & Deterministic Parity

| Mục Tiêu / Goal | Mô Tả Kỹ Thuật / Technical Specification | Hiện Thực Trong Codebase / Codebase Proof |
| :--- | :--- | :--- |
| **Song Sinh Tất Định (Bit-for-Bit Parity)** | Frontend TypeScript chạy độc lập trên trình duyệt (GitHub Pages) nhưng cho kết quả giống hệt từng bit với Backend Python 3.12 FastAPI. | `services/qec-decoder-python/app/surface_code.py` và `web/quanta-qec-lab/src/engine/qecEngine.ts` cùng dùng PRNG 32-bit `Mulberry32` và kiểm chứng bởi `tests/golden_vectors.json` (42 vector chuẩn). |
| **Triệt Tiêu 100% Hội Chứng Dư** | Bộ giải mã Minimum-Weight Perfect Matching (`MWPM`) bảo đảm `residualDefectCount === 0` sau khôi phục trên mọi khoảng cách `d = 3..11`. | Giải chính xác bằng Bitmask DP `O(k * 2^k)` khi `k <= 14` hội chứng và Greedy + 2-opt tất định khi `k > 14`. |
| **Phòng Lab 3D Sống Động 60 FPS** | Biểu diễn trực quan tủ lạnh pha loãng 5 tầng vàng 24K OFHC, chip Transmon Sapphire `15 mK` và chuỗi thí nghiệm 4 pha theo thời gian thực. | `cryoChandelierScene.ts`, `livingQuantumActors.ts`, `quantumActivityDirector.ts`, `StudioStageRuntime`. |
| **Liên Thông Hệ Sinh Thái Google Stim** | Xuất thẳng mạch `.stim` chuẩn `QUBIT_COORDS`, `DEPOLARIZE1/2`, `CX`, `MR`, `DETECTOR`, `OBSERVABLE_INCLUDE` dùng được cho Stim và PyMatching. | `stimExporter.ts` và `services/qec-decoder-python/app/stim_exporter.py`. |

---

## 3. Các Năng Lực Cốt Lõi / Flagship Capabilities

1. **Sân Khấu 3D Tủ Lạnh 5 Tầng & Chip Transmon Xoay (`QuantumCryoStage3D`)**:
   - Dựng hình đầy đủ 5 đĩa đồng mạ vàng 24K OFHC (`50K PT1 Flange`, `4K Pulse-Tube`, `800mK Still`, `100mK Cold Plate`, `15mK MXC Plate`), `48` bó cáp đồng trục siêu dẫn NbTi + bộ suy hao (gộp thành `1` draw call duy nhất), bàn quang học cách rung và chip Sapphire QPU `15 mK`.
   - Cho phép nhấp trực tiếp lên từng qubit Transmon 3D để bơm lỗi `Pauli-X`, `Pauli-Z` hoặc `Pauli-Y` (`iXZ`), kích hoạt hội chứng ổn định X/Z và quan sát cung khôi phục `MWPM` kèm hạt năng lượng chạy dọc chuỗi sửa lỗi.
2. **Phân Tích Ngưỡng Lỗi Willow Lambda & Suy Giảm `T1/T2` (`Tab02ThresholdLab` + `DeepWorkbench`)**:
   - Đồ thị Log-Log `p_L` theo `p` cho `d = 3, 5, 7, 9, 11` cắt nhau sắc nét tại `p_th = 1.0%`, bảng tính khoảng cách mã cần thiết để đạt mục tiêu lỗi logic `10^-6`, `10^-9`, `10^-12`.
   - Bộ mô phỏng suy giảm đơn qubit theo phương trình Lindblad (Nielsen): điều chỉnh `T1` (`us`), `T2` (`us`), chu kỳ QEC (`ns`) liên kết trực tiếp với nhiệt độ cân bằng `T_mxc` từ module Cryostat.
3. **Ngân Sách Nhiệt Tủ Lạnh Pha Loãng 5 Tầng (`Tab03CryostatLab`)**:
   - Quét quy mô từ `100` đến `10,000` qubit vật lý, chọn hệ số ghép kênh `4:1 / 8:1 / 16:1` và so sánh 3 kiến trúc dây dẫn: `Standard NbTi Coax`, `4K Cryo-CMOS MUX` và `Photonic Fiber Link`.
   - Tự động tính điểm nghẽn nhiệt (`4K`, `800mK`, `15mK`), nhiệt độ cân bằng MXC, mật độ photon `5 GHz`, số qubit tối đa mỗi tủ và số module tủ lạnh cần thiết cho cụm 100 qubit logic.
4. **Mô Phỏng Monte-Carlo & Xuất Mạch Google Stim / Hồ Sơ A4 (`DeepWorkbench` + `Tab04StimExportLab`)**:
   - Chạy lô 32 mẫu `Mulberry32` liên tiếp, xác minh tỷ lệ thành công logic và nạp ngược bất kỳ seed nào lên sân khấu 3D ở góc nhìn `Lattice Macro` chỉ bằng 1 cú nhấp chuột (`Load 3D`).
   - Xuất file `.stim`, báo cáo kiểm toán `.json` và chế độ in hồ sơ kỹ thuật A4 (`@media print`).

---

## 4. Phần Cứng Lượng Tử Sống Động 3D — Cryogenic Hardware Actors (`LivingQuantumActors`)

Để không gian tủ lạnh pha loãng `15 mK` truyền tải trọn vẹn chuỗi vận hành phần cứng siêu lạnh đích thực (tuyệt đối không có nhân vật hoạt hình lạc ngữ cảnh trong buồng chân không), dự án tích hợp dàn cơ cấu phần cứng 3D điều phối bởi `quantumActivityDirector.ts` (hoàn toàn không dùng `PointLight`, không cấp phát bộ nhớ trong vòng lặp khung hình):

- **Articulated Cryogenic Microwave-Coax Readout Probe Arm & Golden RF Waveguide Gimbal (`cryo-microwave-probe-arm`)**: Cánh tay dò đọc vi sóng bằng đồng OFHC mạ vàng 24K & titan xước trượt dọc cột Z ngay cạnh tầng Mixing Chamber `15 mK`, có cổ gimbal dẫn sóng RF 2 trục tự động nhắm và phóng chùm xung vi sóng `5.24 GHz` kèm `5` vòng sóng lan truyền trực tiếp xuống các bộ ổn định X/Z ancilla đang kích hoạt.
- **Automated QEC Syndrome-Corrector Laser/Flux Stabilizer Ring (`qec-flux-stabilizer-ring`)**: Vòng ray đôi siêu dẫn ôm quanh đĩa `15 mK MXC` với `3` cụm đầu phát xung từ thông (`flux-emitter-pod-0..2`) quay quỹ đạo liên tục, nhắm thẳng và bắn chùm tia sửa lỗi màu xanh lục-lam/vàng (`cyan/gold`) xuống các qubit dính lỗi `Pauli X/Z` màu đỏ để đưa lưới về cân bằng logic.
- **Traveling Quantum Bus Shuttles (`quantum-bus-shuttles`)**: `6` con thoi cộng hưởng siêu dẫn chuyển động tuần hoàn dọc ray bus lượng tử quanh chu vi đế chip `15 mK` để vận chuyển gói dữ liệu hội chứng.
- **Illuminated 15 mK Cryo-Pulse Telemetry Console (`cryo-pulse-telemetry-console`)**: Trạm đo vi sóng có 5 đèn LED trạng thái tầng nhiệt, màn hình OLED 512x256 vẽ sẵn 4 trạng thái dao động ký (Dilution Stages, RF Probe Gimbal, QEC Flux Emitter, Logical Lock) và vòng hào quang xác thực lục bảo (`consoleLockHalo`) phía trên.
- **Cryogenic Photonic Readout Collimator Tower (`optical-laser-readout-turret`)**: Tháp quang học đọc trạng thái bên trái phát chùm tia lõi + vỏ cộng hưởng cùng `6` gói photon quang học chạy dọc vào tâm chip Sapphire `15 mK`.
- **Microwave Control Pulse Rings, Coax RF Packets, He-3 Cryo Halo & Logical Lock Crown**: `6` vòng sóng vi sóng xanh/tím hạ dần dọc đèn chùm kết hợp `18` gói xung RF chạy dọc `6` bó cáp đồng trục NbTi, màn sương Heli-3 cùng các hạt sương lạnh và vương miện khóa lục bảo khi đạt `0` hội chứng dư.

---

## 5. Giá Trị Kỹ Thuật & Kinh Doanh / Engineering & Business ROI

| Nhóm Đối Tượng / Stakeholder | Giá Trị Thực Tế Mang Lại / Measurable Impact |
| :--- | :--- |
| **Kiến Trúc Sư Phần Cứng Lượng Tử (Quantum Hardware Architects)** | Đánh giá tức thì điểm đánh đổi giữa chi phí qubit (`2d^2 - 1`), mục tiêu `p_L` (`10^-12`) và số lượng tủ lạnh pha loãng cần đầu tư khi chuyển từ cáp đồng trục NbTi sang `Cryo-CMOS` hoặc `Photonic Link`. |
| **Kỹ Sư QEC & Thuật Toán Giải Mã (QEC Decoder Engineers)** | Kiểm thử trực quan đồ thị ghép cặp Manhattan MWPM theo từng lỗi đơn lẻ (`Pauli-X/Z/Y`), đối chiếu với bộ sinh `.stim` để chạy tiếp trên cụm tính toán Stim / PyMatching. |
| **Đội Ngũ R&D & Đào Tạo Doanh Nghiệp (Enterprise R&D & Education)** | Một công cụ song ngữ Anh - Việt chạy ngay trên trình duyệt với `0` cấu hình cài đặt, vừa làm tài liệu sống tương tác, vừa minh chứng chuẩn kiến trúc full-stack (FastAPI + OpenAPI 3.1 + React 18 WebGL2 + CI SAST). |
