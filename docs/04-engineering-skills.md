# 04 // Kỹ Năng Kỹ Thuật Đã Dùng — Engineering Skills Matrix

> Bản đồ năng lực cấp **Solution Architect & Senior/Master Full-Stack / Graphics / Scientific Computing Engineer** được chứng minh trực tiếp bằng mã nguồn, kiểm thử tự động và kiến trúc thực chiến trong dự án **Quanta QEC Surface v4.0**.

---

## 1. Kiến Trúc Hệ Thống & Thiết Kế Hợp Đồng / Solution Architecture & Contracts

### Tiếng Việt
- **Kiến trúc Song Sinh Tất Định Đa Ngôn Ngữ (Cross-Runtime Deterministic Digital Twin)**: Thiết kế song song lõi toán học trên **Python 3.12 FastAPI** (`services/qec-decoder-python`) và **TypeScript Strict** (`web/quanta-qec-lab/src/engine`) chia sẻ chung thuật toán sinh số ngẫu nhiên 32-bit không dấu `Mulberry32` và bộ fixture chuẩn `tests/golden_vectors.json`. Nhờ đó, người dùng trải nghiệm độ trễ `0 ms` ngay trên trình duyệt tĩnh (GitHub Pages) mà vẫn đồng nhất tuyệt đối từng bit với API backend.
- **Contract-First API & Quản Trị Quyết Định Kiến Trúc (ADR)**: Định nghĩa đầy đủ đặc tả **OpenAPI 3.1.0** (`openapi/openapi.yaml`) cho 5 REST endpoint và ghi nhận lý do đánh đổi kỹ thuật qua bộ **Architecture Decision Records** (`docs/ADR-001-Rotated-Surface-Code-MWPM.md`, `docs/ADR-002-Dilution-Cryostat-Scaling-Budget.md`).
- **Containerization & Microservice Hygiene**: Đóng gói dịch vụ backend chạy bằng non-root user (`qecuser`), tích hợp HTTP `HEALTHCHECK` tự động và điều phối full-stack bằng `docker-compose.yml` với điều kiện `condition: service_healthy`.

### English
- **Polyglot Parity Architecture**: Engineered bit-identical QEC, cryogenic thermal, and Stim compiler engines in both Python 3.12 and TypeScript 5.7, locked down by 42 shared golden vectors so static edge deployment and API microservices never drift.
- **OpenAPI 3.1.0 & ADR Governance**: Documented key algorithmic and physical trade-offs in versioned ADRs and validated OpenAPI/Docker Compose manifests automatically inside CI.

---

## 2. Khoa Học Thông Tin Lượng Tử & Tối Ưu Hóa Tổ Hợp / Quantum Algorithms & Math

- **Hình Thức Luận Mã Ổn Định (Stabilizer Formalism)**: Hiện thực chuẩn xác mã bề mặt xoay `[[d^2, 1, d]]` cho mọi khoảng cách lẻ `d in {3, 5, 7, 9, 11}`, đảm bảo tính giao hoán giữa toàn bộ `X-stabilizer` và `Z-stabilizer` (`|S_X cap S_Z| in {0, 2}`) và kiểm tra lỗi logic đại số qua phép chống giao hoán trên đường `X_L`, `Z_L`.
- **Thuật Toán Tối Ưu Tổ Hợp Lai (Hybrid MWPM Solver)**:
  - Thiết kế đồ thị giải mã trên lưới Manhattan tích hợp hai nút biên ảo để xử lý cả cặp hội chứng nội tại và hội chứng chạm biên.
  - Kết hợp **Bitmask Dynamic Programming `O(k * 2^k)`** cho nghiệm tối ưu toàn cục khi `k <= 14` với **Greedy + 2-opt Local Search** tất định khi `k > 14`, đảm bảo độ phức tạp ổn định mà không phụ thuộc thư viện C++ bản địa khó đóng gói đa nền tảng.
- **Mô Hình Hóa Vật Lý Lượng Tử & Siêu Lạnh**:
  - Mô phỏng quy luật ngưỡng lỗi Google Willow `Lambda = p_th / p`, phương trình chủ Lindblad của Nielsen cho suy giảm `T1/T2` theo chu kỳ QEC, và mô hình phi tuyến công suất pha loãng `Q_dot = alpha * T^2` liên kết phân bố photon nhiệt Bose-Einstein ở `5 GHz`.
- **Biên Dịch Mạch Thực Nghiệm (`Google Stim`)**: Xây dựng trình sinh mã `.stim` chuẩn cú pháp gồm `QUBIT_COORDS`, `DEPOLARIZE1`, `DEPOLARIZE2`, 4 lớp cổng `CX` không xung đột pha, `MR`, `DETECTOR` liên vòng và `OBSERVABLE_INCLUDE`.

---

## 3. Kỹ Thuật Đồ Họa 3D Thời Gian Thực & GLSL / Real-Time 3D Graphics & Procedural Art

- **Lập Trình Shader GLSL Chuyên Sâu (`quantumCryoShaders.ts`, `glslShaderLibrary.ts`)**: Tự viết 5 cặp vertex/fragment shader bao gồm `QuantumCryoShimmerGLSL` (phản xạ kim loại dị hướng tiện tròn radial lathe tangent basis + Schlick Fresnel cho vàng 24K OFHC), `SectionCutawayGLSL` (mặt cắt kiến trúc có viền poche), `SapphireTransmonWaveGLSL` (sóng mạch Sapphire) và `VolumetricFieldGLSL` (trường thể tích cộng tính).
- **Procedural PBR & IBL Không Cần File Ngoại Vi**: Xây dựng xưởng sinh texture PBR (`proceduralPbrFoundry.ts`) tạo bản đồ `albedo`, `normal`, `roughness`, `metalness`, `emissive` bằng thuật toán tất định và 2 môi trường PMREM IBL (`AtelierSoftboxPMREM`, `ObsidianLabPMREM`), giúp repo nhẹ gọn và tải tức thì.
- **Tối Ưu Hình Học & Living World Rigging**:
  - Tự viết bộ gộp hình học không chỉ số (`mergeNormalizedGeometries`) và chuẩn hóa UV theo không gian thế giới (`normalizeWorldSpaceUvs`) cho `LatheGeometry`, nén `48` bó cáp đồng trục + bộ suy hao vào đúng `1` draw call.
  - Xây dựng hệ khớp phân cấp 3D (`LivingQuantumActors`) cùng máy trạng thái đạo diễn 4 pha (`quantumActivityDirector.ts`) tạo hoạt ảnh mượt mà bằng hàm giảm chấn độc lập tốc độ khung hình (`dampValue` = `1 - exp(-speed * dt)`).

---

## 4. Kỹ Thuật Hiệu Năng Trình Duyệt & Trải Nghiệm Người Dùng / Performance & UX Engineering

- **Zero-Allocation Render Loop**: Tách biệt hoàn toàn trạng thái React khỏi vòng lặp `requestAnimationFrame`; sử dụng `StageScratchPool` cấp phát trước mọi `Vector3`, `Matrix4`, `Quaternion`, `Color`, `Raycaster` và cập nhật bộ đếm FPS / trạng thái hover trực tiếp qua DOM refs để triệt tiêu React re-render ở `60 FPS`.
- **Chiến Lược Anti-Lag Đa Tầng GPU & SwiftShader (`StudioStageRuntime`)**:
  - Chủ động phát hiện trình dựng phần mềm (`SwiftShader` / `llvmpipe`), chuyển đổi shadow map (`2048 -> 512`), tắt auto-update shadow, đặt nhịp frame pacing `145 ms` và áp dụng hàng rào đồng bộ không chặn **WebGL2 `fenceSync`** (`<= 1` khung đang xếp hàng).
  - Quản lý vòng đời GPU toàn diện: `IntersectionObserver` tự ngắt khi khuất tầm nhìn, `visibilitychange` ngắt khi chuyển tab, `tvt:pause-bg-webgl` đưa GPU về `0%` khi mở hộp thoại đọc tài liệu, và giải phóng tài nguyên triệt để (`DisposableRegistry`, `disposeThreeSceneGraph`).
- **Tối Ưu Tải Ban Đầu & Đáp Ứng Mọi Màn Hình**: Chia chunk Vite theo kiến trúc (`vendor-react`, `vendor-three`, `graphics-aaa`, `workbench-deep`, lazy `ProjectDocsDrawer`), bảo đảm `0px` tràn ngang trên cả desktop `1440x900` và mobile `390x844`, giữ nguyên trải nghiệm cuộn trang tự nhiên không bị canvas nuốt sự kiện wheel.

---

## 5. An Toàn Ứng Dụng, Kiểm Thử Tự Động & CI/CD / Security, Testing & DevOps Rigor

- **An Ninh Giao Diện Theo Chuẩn OWASP**: Thiết lập Strict CSP không có `'unsafe-eval'`, không nạp tài nguyên từ domain lạ, dựng toàn bộ giao diện và trình đọc Markdown bằng React JSX thuần không sử dụng sink tiêm HTML.
- **Kim Tự Tháp Kiểm Thử Xuyên Ngôn Ngữ**:
  - **Backend (`pytest`)**: `60` bài kiểm thử bao phủ hình học mã xoay, giao hoán ổn định, giải mã MWPM, ngân sách nhiệt 5 tầng, trình xuất Stim, 5 REST endpoints và 42 vector chuẩn.
  - **Frontend (`Vitest`)**: `108+` bài kiểm thử bao gồm `qecEngine.test.ts` (37), `goldenVectors.test.ts` (42), `cryoAndStim.test.ts` (16), `quantumActivityDirector.test.ts` (7), `wave9Smoothness.test.ts` (6), cùng bộ kiểm thử xác thực 4 tài liệu kỹ thuật `projectDocs.test.ts`.
  - **Kiểm Thử Thị Giác & Trình Duyệt Thực (`Playwright`)**: Tự động kiểm tra `0` lỗi console/pageerror, `0px` horizontal overflow ở `1440x900` và `390x844`, và kiểm định trực tiếp ảnh chụp màn hình.
- **CI/CD Tự Động Hóa Toàn Diện (`.github/workflows/ci-and-deploy.yml`)**: Thực thi song song job `backend-test` (Python 3.12 + OpenAPI/Compose schema check + pytest) và `frontend-build-and-test` (Node 22 + SAST check + Vitest + Vite production build), chỉ tự động triển khai lên GitHub Pages khi cả hai cổng chất lượng đều xanh 100%.

---

## 6. Ma Trận Tổng Hợp Năng Lực / Master Competency Matrix

| Lĩnh Vực Năng Lực / Domain | Bằng Chứng Cụ Thể Trong Dự Án / Concrete Artifact | Kiểm Chứng / Verification Proof |
| :--- | :--- | :--- |
| **System & Parity Architecture** | `surface_code.py` <-> `qecEngine.ts`, `openapi.yaml`, `ADR-001`, `ADR-002` | `42` golden vectors pass đồng thời trên `pytest` và `Vitest` |
| **Quantum QEC & Optimization** | Bitmask DP `O(k * 2^k)` + 2-opt MWPM, Nielsen Lindblad, `stimExporter.ts` | `0` residual syndrome trên toàn bộ lô Monte-Carlo & mọi `d = 3..11` |
| **Cryogenic Thermal Physics** | `cryoEngine.ts`, `cryo_budget.py` (5-stage cascade & Bose-Einstein photons) | `16` Vitest + `pytest` kiểm tra cân bằng nhiệt `100..10,000` qubit |
| **Real-Time WebGL2 & GLSL** | `cryoChandelierScene.ts`, `quantumCryoShaders.ts`, `livingQuantumActors.ts` | `0` PointLight, `5` custom GLSL shaders, `O(1)` instanced draw calls |
| **Browser Performance Engineering** | `studioStageRuntime.ts`, `vite.config.ts`, `wave9Runtime.ts` | WebGL2 `fenceSync`, SwiftShader tiering, `tvt:pause-bg-webgl` 0% GPU |
| **AppSec, QA & CI/CD** | `index.html` Strict CSP, `Dockerfile` non-root, `ci-and-deploy.yml`, `ProjectDocsDrawer.tsx` | CI SAST gate, `0` console errors, `0px` desktop/mobile overflow |
