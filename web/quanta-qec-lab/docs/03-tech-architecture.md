# 03 // Công Nghệ Bên Trong — Tech Stack & System Architecture

> Phân tích chi tiết công nghệ thực tế trong mã nguồn **Quanta QEC Surface v4.0**: phiên bản thư viện xác thực từ `package.json` và `requirements.txt`, kiến trúc mô-đun song sinh Python/TypeScript, động cơ giải mã `MWPM`, mô hình vật lý siêu lạnh `15 mK`, pipeline WebGL2 `60 FPS` chống lag trên SwiftShader (0 `PointLight`), và tiêu chuẩn bảo mật OWASP Strict CSP.

---

## 1. Bảng Công Nghệ Chính Xác / Verified Tech Stack

### Frontend SPA (`web/quanta-qec-lab/package.json`)
| Thành Phần / Layer | Công Nghệ & Phiên Bản Thực Tế | Vai Trò Trong Hệ Thống |
| :--- | :--- | :--- |
| **UI Framework** | `react ^18.3.1`, `react-dom ^18.3.1` | Giao diện Archetype A2 Persistent-Stage Workbench, `React.lazy` + `Suspense` cho Deep Workbench & Docs Reader. |
| **3D / WebGL2 Engine** | `three ^0.170.0`, `@types/three ^0.170.0` | Dựng tủ lạnh 5 tầng vàng 24K OFHC, chip Transmon Sapphire, 5 Custom GLSL shaders & Living World Actors. |
| **Language & Compiler** | `typescript ^5.7.2` (`strict: true`, target `ES2022`) | An toàn kiểu tuyệt đối (`noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`). |
| **Bundler & Test Runner** | `vite ^6.0.5`, `@vitejs/plugin-react ^4.3.4`, `vitest ^2.1.8` | Đóng gói `manualChunks` tách biệt `vendor-react`, `vendor-three`, `graphics-aaa`, `workbench-deep`; test suite Node environment. |
| **CI Runtime** | Node `22` (GitHub Actions) | Chạy SAST grep, Vitest, `tsc -b && vite build` và deploy GitHub Pages. |

### Backend Service (`services/qec-decoder-python/requirements.txt` & `Dockerfile`)
| Thành Phần / Layer | Công Nghệ & Phiên Bản Thực Tế | Vai Trò Trong Hệ Thống |
| :--- | :--- | :--- |
| **Runtime & Container** | `python:3.12-slim`, non-root user `qecuser` | Thực thi microservice QEC độc lập với `HEALTHCHECK` tích hợp sẵn trên cổng `8000`. |
| **API Framework** | `fastapi >=0.115.0,<1.0.0`, `uvicorn[standard] >=0.30.0,<1.0.0` | Cung cấp 5 REST endpoints chuẩn OpenAPI `3.1.0` (`openapi/openapi.yaml`). |
| **Schema Validation** | `pydantic >=2.9.0,<3.0.0` | Ràng buộc chặt miền giá trị `distance`, `physical_error_rate`, `seed`, `physical_qubits`, `rounds`. |
| **Testing & Contracts** | `pytest >=8.3.0,<9.0.0`, `httpx >=0.27.0,<1.0.0`, `PyYAML >=6.0.2,<7.0.0` | 60 bài kiểm thử đơn vị & tích hợp API cùng xác thực hợp đồng OpenAPI 3.1.0 và `docker-compose.yml`. |

---

## 2. Kiến Trúc Monorepo & Phân Tầng Mô-Đun / Modular Architecture

```text
quanta-qec-surface/
|-- services/qec-decoder-python/           # Python 3.12 FastAPI QEC & Cryostat Microservice
|   |-- app/
|   |   |-- surface_code.py                # Rotated [[d^2, 1, d]] lattice, Mulberry32, MWPM, Willow Lambda
|   |   |-- cryo_budget.py                 # 5-stage thermal cascade (50K -> 4K -> 800mK -> 100mK -> 15mK)
|   |   |-- stim_exporter.py               # Valid Google Stim (.stim) surface code memory compiler
|   |   `-- main.py                        # FastAPI app, strict CORS allowlist, 5 REST endpoints
|   |-- tests/                             # test_surface_code, test_cryo_and_stim, test_api, test_golden_vectors
|   `-- Dockerfile                         # Non-root Python 3.12-slim image (user: qecuser)
|-- web/quanta-qec-lab/                    # React 18 + TS + Three.js WebGL2 Studio SPA
|   |-- docs/                              # 4 standalone bilingual docs imported via Vite ?raw
|   |-- src/
|   |   |-- engine/
|   |   |   |-- qecEngine.ts               # Exact TS parity twin + Nielsen T1/T2 + Monte-Carlo batch
|   |   |   |-- cryoEngine.ts              # Exact TS parity twin for 5-stage dilution refrigerator
|   |   |   |-- stimExporter.ts            # Exact TS parity twin for .stim circuit synthesis
|   |   |   |-- cryoChandelierScene.ts     # 3D scene controller, merged geometry, O(1) InstancedMesh QPU
|   |   |   |-- livingQuantumActors.ts     # Cryo Microwave Probe Gimbal, QEC Flux Emitter Ring, Bus Shuttles, OLED Console
|   |   |   |-- quantumActivityDirector.ts # Deterministic 4-phase choreography FSM (7.5s/phase)
|   |   |   `-- wave9Runtime.ts            # Delta clamp, exp damping, shortcuts & scene disposal utilities
|   |   |-- graphics/
|   |   |   |-- studioStageRuntime.ts      # Adaptive WebGL2 runtime, SwiftShader pacing, fenceSync, GPU pause
|   |   |   |-- quantumCryoShaders.ts      # QuantumCryoShimmerGLSL & SapphireTransmonWaveGLSL
|   |   |   |-- glslShaderLibrary.ts       # StudioBackdropDome, SectionCutaway, VolumetricField shaders
|   |   |   |-- proceduralPbrFoundry.ts    # Procedural gold, fluted bronze, titanium, PCB & breadboard PBR
|   |   |   |-- proceduralPmrem.ts         # Pre-baked AtelierSoftboxPMREM & ObsidianLabPMREM IBL
|   |   |   `-- spatialToolsOverlay.ts     # SectionPlaneController for radiation-shield cutaway
|   |   |-- components/                    # QuantumCryoStage3D, DeepWorkbench, Tab02..04, ProjectDocsDrawer
|   |   `-- i18n/translations.ts           # Bilingual EN / VI dictionary (zero UI emojis)
|-- openapi/openapi.yaml                   # OpenAPI 3.1.0 contract (5 endpoints)
|-- tests/golden_vectors.json              # Shared cross-runtime parity fixtures (Python <-> TypeScript)
`-- docs/                                  # ADR-001, ADR-002 + mirrored 01..04 engineering dossier
```

### Giao Diện API Backend (`services/qec-decoder-python/app/main.py`)
| Phương Thức | Đường Dẫn | Chức Năng |
| :--- | :--- | :--- |
| `GET` | `/health` | Trả trạng thái dịch vụ, khoảng cách hỗ trợ `[3, 5, 7, 9, 11]`, ngưỡng `p_th = 0.01`, tên bộ giải mã. |
| `POST` | `/api/v1/qec/decode-lattice` | Bơm lỗi theo hạt giống `Mulberry32` hoặc danh sách qubit thủ công, tính hội chứng XOR và giải `MWPM`. |
| `POST` | `/api/v1/qec/threshold-curve` | Tính chuỗi Log-Log `p_L(p, d)`, hệ số `Lambda`, chế độ ngưỡng và khoảng cách cho `10^-6 / 10^-9 / 10^-12`. |
| `POST` | `/api/v1/cryo/thermal-budget` | Tính tải nhiệt 5 tầng (`50K -> 15mK`), nhiệt cân bằng MXC, photon `5 GHz` và đường cong `100..10,000` qubit. |
| `POST` | `/api/v1/qec/export-stim` | Biên dịch mạch nhớ bề mặt xoay Google Stim (`.stim`) theo cơ sở `Z`/`X` và đếm cổng CX/Detector. |

---

## 3. Các Động Cơ Toán Học & Vật Lý Cốt Lõi / Core Math & Physics Engines

### A. Mã Bề Mặt Xoay `[[d^2, 1, d]]` & Bộ Giải Mã Lai `MWPM` (`ADR-001`)
- **Hình học lưới**: `d^2` qubit dữ liệu nằm trên đỉnh `(r, c)`; các plaquette bên trong trọng số 4 xen kẽ `(r + c) % 2 === 0` (`X-stabilizer`) và `1` (`Z-stabilizer`); các bộ ổn định biên trọng số 2 đặt dọc biên trên/dưới cho `X` và trái/phải cho `Z`, tổng cộng `d^2 - 1` ancilla. Mọi cặp `(S_X, S_Z)` giao nhau tại `0` hoặc `2` qubit nên luôn giao hoán.
- **Đồ thị giải mã & thuật toán lai**:
  - Xây dựng đồ thị giải mã gồm `(d^2 - 1) / 2` đỉnh thực và `2` đỉnh biên ảo (`BOUNDARY`); khoảng cách ngắn nhất và đường đi qua từng qubit dữ liệu được tính bằng BFS tất định.
  - Khi số hội chứng `k <= 14`: chạy **Quy Hoạch Động Bitmask Chính Xác `O(k * 2^k)`** để tìm phép ghép cặp tổng trọng số nhỏ nhất toàn cục (bao gồm ghép cặp đôi hoặc nối ra biên gần nhất).
  - Khi `k > 14` (kịch bản nhiễu nặng trên `d = 11`): chuyển sang **Greedy sắp trọng số + tối ưu cục bộ 2-opt tất định**, bảo đảm tốc độ tức thì và kết quả đồng nhất 100% giữa Python và TypeScript.
- **Đồng nhất PRNG xuyên nền tảng**: `Mulberry32` dùng phép nhân số nguyên không dấu 32-bit (`Math.imul` + `>>> 0` trên TypeScript, `& 0xFFFFFFFF` trên Python), loại bỏ hoàn toàn sai khác dấu phẩy động giữa hai runtime.

### B. Động Cơ Nhiệt Siêu Lạnh 5 Tầng & Suy Giảm Transmon (`ADR-002`)
- **Công suất làm lạnh tham chiếu**: `50K` (`40 W`), `4K` (`1.8 W`), `800mK` (`40 mW`), `100mK` (`400 uW`), và `15mK MXC` (`25.0 uW`).
- **Nhiệt độ cân bằng phi tuyến MXC**: Công suất pha loãng tỷ lệ bậc hai với nhiệt độ `Q_dot = alpha * T^2` (`alpha = 25 / 15^2`). Khi tải vượt `25 uW`, `T_mxc = sqrt(Q_load / alpha)` kéo theo mật độ photon nhiệt Bose-Einstein ở `5 GHz`: `n_th = 1 / (exp(239.96 / T_mxc) - 1)`.
- **Phương trình Lindblad Nielsen (`computeTransmonDecoherenceFidelity`)**:
  - Ràng buộc vật lý `T2_eff = min(T2, 2 * T1)`, tính độ tin cậy quá trình `F_proc = (1 + exp(-t/T1) + 2*exp(-t/T2_eff)) / 4` và độ tin cậy trung bình `F_avg = (2*F_proc + 1) / 3`, cộng thêm xác suất kích thích nhiệt `n_th / (1 + 2*n_th)`.

---

## 4. Kiến Trúc Đồ Họa WebGL2 & Chiến Lược 60 FPS Chống Lag / 60 FPS SwiftShader Strategy

Pipeline đồ họa trong `StudioStageRuntime` (`src/graphics/studioStageRuntime.ts`) và `CryoChandelierSceneController` (`src/engine/cryoChandelierScene.ts`) áp dụng kỷ luật hiệu năng khắt khe để đạt mượt mà trên cả GPU rời, iGPU và trình dựng phần mềm SwiftShader:

1. **Tuyệt Đối `0 PointLight` Trong Toàn Bộ Cảnh 3D**:
   - Loại bỏ 100% `PointLight` (vốn gây nhân bội chi phí fragment shader và không thể cache bóng tốt trên SwiftShader).
   - Thay thế bằng **3 nguồn sáng nhẹ cố định**: `1 HemisphereLight` + `1 DirectionalLight` chính có shadow map (`keyLight`) + `1 DirectionalLight` tạo viền (`rimLight`), kết hợp **2 bản đồ môi trường PMREM IBL dựng sẵn 1 lần** (`AtelierSoftboxPMREM` & `ObsidianLabPMREM`, kiểm tra dirty-flag, không bao giờ rebuild trong `requestAnimationFrame`).
2. **5 Shader GLSL Tùy Biến & 5 Bộ Vật Liệu PBR Sinh Thủ Tục**:
   - `StudioBackdropDomeGLSL`: vòm studio đa dải mượt không cần texture skybox nặng.
   - `QuantumCryoShimmerGLSL`: mô phỏng đồng mạ vàng 24K tiện đồng tâm dị hướng (radial lathe tangent basis, Schlick Fresnel, cảnh báo nhiệt đỏ ấm khi `uThermalLoad > 0.82`).
   - `SectionCutawayGLSL`: mặt cắt động vỏ chắn bức xạ có viền cắt poche sáng.
   - `SapphireTransmonWaveGLSL`: bề mặt đế chip Sapphire phản hồi nhịp vi sóng và trạng thái lưới.
   - `VolumetricFieldGLSL`: trường từ thông kết hợp cộng tính quanh chip `15 mK`.
   - Bộ sinh PBR thủ tục (`proceduralPbrFoundry.ts`): tạo texture `256x256` (`champagne-gold`, `fluted-bronze`, `brushed-titanium`, `obsidian copper PCB`, `optical breadboard`) không cần tải asset nhị phân từ ngoài.
3. **Tối Ưu Draw Call `O(1)` & `0` Cấp Phát Bộ Nhớ Mỗi Khung Hình**:
   - `mergeNormalizedGeometries()` gộp toàn bộ `48` bó cáp đồng trục NbTi + bộ suy hao vào `1` draw call duy nhất; gộp toàn bộ phần cứng titanium và khung vàng vào các mesh hợp nhất.
   - Sử dụng `InstancedMesh` cho tối đa `121` qubit dữ liệu (`d=11`), `120` plaquette ổn định, vòng beacon hội chứng, hạt năng lượng MWPM, `18` gói xung RF cáp đồng trục, `6` photon laser và các hạt sương lạnh.
   - Toàn bộ phép biến đổi khung hình tái sử dụng bộ đệm cấp phát trước (`StageScratchPool` gồm `vec3A..D`, `mat4A..B`, `quatA`, `colorA..B`, `raycaster`) và `tmpMat4/tmpPos/tmpScale` trong `LivingQuantumActors` — **0 lần cấp phát `new THREE.Vector3()` trong `onFrame`**.
4. **Cơ Chế Nhận Diện SwiftShader & Điều Tiết Backpressure WebGL2**:
   - `detectRenderTier()` kiểm tra `WEBGL_debug_renderer_info` theo biểu thức `/swiftshader|llvmpipe|softpipe|mesa offscreen/i`.
   - Ở nhánh `balanced-swiftshader`: khóa `maxDpr = 1.0`, `shadowMapSize = 512`, `PCFShadowMap`, `shadowMap.autoUpdate = false`, nhịp nghỉ tối thiểu `145 ms` qua `setTimeout` nhường main thread, và dùng **WebGL2 `fenceSync` + `clientWaitSync` không chặn** giới hạn tối đa `<= 1` khung GPU đang xếp hàng.
   - Ở nhánh `high-gpu`: giới hạn DPR thông minh (`1.25` trên iGPU, `1.5` trên dGPU), tự động hạ bậc chất lượng (`stepDownHardwareQuality`) nếu xuất hiện chuỗi khung chậm `> 24 ms`, và tạm hoãn render `220 ms` trong cơn cuộn trang (`handleScrollBurst`).
5. **Tạm Dừng 0% GPU Thông Minh**:
   - Kết hợp `document.visibilitychange`, `IntersectionObserver` (dừng ngay khi canvas khuất khỏi viewport) và sự kiện tùy biến `window.addEventListener('tvt:pause-bg-webgl', this.handleModalPause)`. Khi người dùng mở trình đọc tài liệu `ProjectDocsDrawer`, WebGL nền tiêu thụ **0% GPU** cho đến khi đóng lại.
6. **Phân Tách Gói Mã (`vite.config.ts` `manualChunks`)**:
   - Tách riêng `vendor-react`, `vendor-three`, `graphics-aaa`, `workbench-deep` (chỉ mount sau `180 ms` sau lần vẽ 3D đầu tiên) và `ProjectDocsDrawer` (chỉ tải khi người dùng bấm nút `Docs & Tech`).

---

## 5. Bảo Mật Ứng Dụng & Tiêu Chuẩn OWASP Strict CSP / Security Posture

1. **OWASP Strict Content-Security-Policy (`web/quanta-qec-lab/index.html`)**:
   ```text
   default-src 'self';
   script-src 'self';
   style-src 'self' 'unsafe-inline';
   font-src 'self' data:;
   img-src 'self' data: blob:;
   connect-src 'self' http://localhost:8000 http://127.0.0.1:8000;
   object-src 'none';
   base-uri 'self';
   form-action 'self';
   ```
   Không cho phép `'unsafe-eval'`, không tải script ngoài, khóa hoàn toàn phần tử plugin bằng `object-src 'none'`.
2. **Zero-XSS React Rendering & Cổng Kiểm Soát SAST Trong CI**:
   - Toàn bộ UI và bộ phân tích Markdown tích hợp (`ProjectDocsDrawer.tsx`) chỉ dựng cây React JSX thuần túy — tuyệt đối không chèn HTML thô vào DOM và không thực thi chuỗi động.
   - Pipeline `.github/workflows/ci-and-deploy.yml` chạy bước **SAST security hygiene check** quét toàn bộ thư mục `web/quanta-qec-lab/src` và xác minh CSP trên `index.html` trước mọi bản dựng.
3. **Bảo Mật Container & API Backend**:
   - `Dockerfile` chạy bằng tài khoản không đặc quyền `qecuser` (`adduser --disabled-password`).
   - FastAPI chỉ mở CORS cho `localhost:5173`, `127.0.0.1:5173`, `https://tvt987.github.io`, `allow_credentials=False`, và giới hạn phương thức `GET`, `POST`, `OPTIONS`.
