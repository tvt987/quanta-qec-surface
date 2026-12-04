export type Lang = "en" | "vi";

export interface Dictionary {
  brandTitle: string;
  brandSubtitle: string;
  versionBadge: string;
  cryoStatusTag: string;
  kpiCodeLabel: string;
  kpiThresholdLabel: string;
  kpiLambdaLabel: string;
  kpiMxcLabel: string;
  tabs: {
    tab01: string;
    tab02: string;
    tab03: string;
    tab04: string;
  };
  tab01: {
    viewportTitle: string;
    viewportHint: string;
    camIso: string;
    camTop: string;
    camCryo: string;
    clickModeLabel: string;
    clickModeX: string;
    clickModeZ: string;
    injectBtnPrefix: string;
    injectBtnSuffix: string;
    decodeBtn: string;
    clearBtn: string;
    distanceLabel: string;
    noiseRateLabel: string;
    seedLabel: string;
    nextSeed: string;
    verdictAwaiting: string;
    verdictSuccess: string;
    verdictFailure: string;
    verdictClean: string;
    dataQubits: string;
    ancillas: string;
    syndromeDefects: string;
    matchingChains: string;
    residualDefects: string;
    logicalErrors: string;
    ledgerTitle: string;
    ledgerEmpty: string;
    colType: string;
    colPair: string;
    colWeight: string;
    colQubits: string;
    legendData: string;
    legendXStab: string;
    legendZStab: string;
    legendDefect: string;
    legendChain: string;
    rendererWebgl: string;
    rendererSvg: string;
    motionPause: string;
    motionResume: string;
    resetCam: string;
  };
  shortcuts: {
    triggerLabel: string;
    title: string;
    closeLabel: string;
    tabsDesc: string;
    spaceDesc: string;
    resetDesc: string;
    langDesc: string;
    helpDesc: string;
  };
  tab02: {
    title: string;
    subtitle: string;
    probeLabel: string;
    regimeBelow: string;
    regimeAt: string;
    regimeAbove: string;
    lambdaCardTitle: string;
    lambdaSubtext: string;
    willowRef: string;
    chartTitle: string;
    xAxisLabel: string;
    yAxisLabel: string;
    thresholdLabel: string;
    tableTitle: string;
    colDist: string;
    colPhys: string;
    colPL: string;
    colLifetime: string;
    targetsTitle: string;
    targetUnachievable: string;
    targetQubits: string;
  };
  tab03: {
    title: string;
    subtitle: string;
    qubitsLabel: string;
    distanceLabel: string;
    muxLabel: string;
    archLabel: string;
    archCoax: string;
    archCmos: string;
    archPhotonic: string;
    mxcTemp: string;
    photonOcc: string;
    logicalCap: string;
    cryoModules: string;
    maxSingleCryo: string;
    heatLoad: string;
    capacity: string;
    headroom: string;
    utilization: string;
    statusNominal: string;
    statusWarning: string;
    statusOverload: string;
    chartTitle: string;
    chartCeiling: string;
    chartXAxis: string;
    chartYAxis: string;
  };
  tab04: {
    title: string;
    subtitle: string;
    distanceLabel: string;
    roundsLabel: string;
    basisLabel: string;
    noiseLabel: string;
    copyStim: string;
    copied: string;
    downloadStim: string;
    downloadReport: string;
    totalQubits: string;
    detectors: string;
    cxGates: string;
    circuitLines: string;
    previewHeader: string;
  };
  loadingModule: string;
  footerLeft: string;
  footerRight: string;
}

export const TRANSLATIONS: Record<Lang, Dictionary> = {
  en: {
    brandTitle: "QUANTA QEC SURFACE",
    brandSubtitle: "Fault-Tolerant Rotated Surface Code, MWPM Syndrome Decoder & 15mK Cryostat Twin",
    versionBadge: "v3.0 GOLD",
    cryoStatusTag: "MXC 15.0 mK",
    kpiCodeLabel: "SURFACE CODE",
    kpiThresholdLabel: "THRESHOLD p_th",
    kpiLambdaLabel: "SUPPRESSION LAMBDA",
    kpiMxcLabel: "15mK MXC LOAD",
    tabs: {
      tab01: "01 // 3D SURFACE CODE & MWPM DECODER",
      tab02: "02 // ERROR THRESHOLD & LAMBDA SUPPRESSION",
      tab03: "03 // 15mK DILUTION CRYOSTAT THERMAL BUDGET",
      tab04: "04 // STIM CIRCUIT & QEC REPORT EXPORT",
    },
    tab01: {
      viewportTitle: "3D ROTATED PLANAR QUBIT LATTICE",
      viewportHint: "Click any data qubit sphere to inject Pauli noise; drag to orbit, scroll to zoom.",
      camIso: "LATTICE ISO",
      camTop: "TOP GRID",
      camCryo: "CRYO STACK",
      clickModeLabel: "CLICK GATE FAULT",
      clickModeX: "X BIT-FLIP",
      clickModeZ: "Z PHASE-FLIP",
      injectBtnPrefix: "INJECT",
      injectBtnSuffix: "PHYSICAL GATE NOISE",
      decodeBtn: "RUN MWPM DECODER",
      clearBtn: "CLEAR LATTICE",
      distanceLabel: "CODE DISTANCE (d)",
      noiseRateLabel: "PHYSICAL ERROR RATE (p)",
      seedLabel: "DETERMINISTIC SEED",
      nextSeed: "STEP",
      verdictAwaiting: "SYNDROME DEFECTS ACTIVE — RUN MWPM DECODER",
      verdictSuccess: "LOGICAL SUCCESS — 0 RESIDUAL SYNDROME DEFECTS",
      verdictFailure: "LOGICAL ERROR — CHAIN SPAN EXCEEDED t = (d-1)/2",
      verdictClean: "NOISE-FREE GROUND STATE — CLICK QUBIT OR INJECT NOISE",
      dataQubits: "DATA QUBITS (d^2)",
      ancillas: "ANCILLAS (d^2-1)",
      syndromeDefects: "SYNDROME DEFECTS",
      matchingChains: "MWPM CHAINS",
      residualDefects: "RESIDUAL DEFECTS",
      logicalErrors: "LOGICAL X / Z",
      ledgerTitle: "MWPM SYNDROME MATCHING LEDGER",
      ledgerEmpty: "No active matching chains. Inject physical noise or click qubits, then run MWPM.",
      colType: "OP",
      colPair: "DEFECT MATCH",
      colWeight: "WT",
      colQubits: "RECOVERY QUBITS",
      legendData: "Data Qubit",
      legendXStab: "X-Stabilizer",
      legendZStab: "Z-Stabilizer",
      legendDefect: "Syndrome Fault",
      legendChain: "MWPM Recovery",
      rendererWebgl: "WEBGL 3D LIVE",
      rendererSvg: "INTERACTIVE SVG FALLBACK",
      motionPause: "PAUSE",
      motionResume: "PLAY",
      resetCam: "RESET CAM",
    },
    shortcuts: {
      triggerLabel: "KEYS ?",
      title: "STUDIO KEYBOARD SHORTCUTS",
      closeLabel: "ESC",
      tabsDesc: "Switch workbench tabs",
      spaceDesc: "Play / Pause 3D lattice pulse",
      resetDesc: "Smooth reset 3D camera",
      langDesc: "Toggle EN / VI language",
      helpDesc: "Toggle shortcut legend",
    },
    tab02: {
      title: "ERROR THRESHOLD & WILLOW LAMBDA SUPPRESSION",
      subtitle: "Analytic logical error scaling p_L = 0.1 * (p / p_th)^((d + 1) / 2) crossing cleanly at p_th = 1.0%.",
      probeLabel: "PHYSICAL ERROR PROBE (p)",
      regimeBelow: "BELOW THRESHOLD (EXPONENTIAL SUPPRESSION)",
      regimeAt: "AT CRITICAL THRESHOLD (p = p_th)",
      regimeAbove: "ABOVE THRESHOLD (LARGER d DEGRADES p_L)",
      lambdaCardTitle: "ERROR SUPPRESSION FACTOR (LAMBDA)",
      lambdaSubtext: "Factor reduction in p_L per +2 increase in distance d",
      willowRef: "Google Willow Ref: Lambda = 2.14",
      chartTitle: "LOG-LOG SURFACE CODE THRESHOLD CURVES (d = 3, 5, 7, 9, 11)",
      xAxisLabel: "Physical Gate Error Rate p (%)",
      yAxisLabel: "Logical Error Rate per Cycle p_L",
      thresholdLabel: "p_th = 1.0%",
      tableTitle: "CODE DISTANCE OVERHEAD AT PROBE p",
      colDist: "DISTANCE",
      colPhys: "PHYS / LOGICAL",
      colPL: "LOGICAL p_L",
      colLifetime: "CYCLES / ERROR",
      targetsTitle: "FAULT-TOLERANT TARGET DISTANCE CALCULATOR",
      targetUnachievable: "Unachievable above p_th",
      targetQubits: "phys qubits / logical",
    },
    tab03: {
      title: "15mK DILUTION REFRIGERATOR THERMAL BUDGET",
      subtitle: "Multi-stage cryogenic heat load cascade (4K Pulse-Tube -> 800mK Still -> 15mK Mixing Chamber) from 100 to 10,000 physical qubits.",
      qubitsLabel: "PHYSICAL QUBITS",
      distanceLabel: "LOGICAL CODE DISTANCE",
      muxLabel: "READOUT MUX RATIO",
      archLabel: "CRYO WIRING ARCHITECTURE",
      archCoax: "Standard NbTi Coax",
      archCmos: "4K Cryo-CMOS MUX",
      archPhotonic: "Photonic Fiber Link",
      mxcTemp: "EQUILIBRIUM MXC TEMP",
      photonOcc: "5 GHz THERMAL PHOTONS",
      logicalCap: "LOGICAL QUBIT CAPACITY",
      cryoModules: "CRYOSTAT MODULES REQ.",
      maxSingleCryo: "MAX SINGLE-CRYO QUBITS",
      heatLoad: "HEAT LOAD",
      capacity: "CAPACITY",
      headroom: "HEADROOM",
      utilization: "UTILIZATION",
      statusNominal: "NOMINAL",
      statusWarning: "NEAR LIMIT",
      statusOverload: "THERMAL OVERLOAD",
      chartTitle: "15mK MIXING CHAMBER SCALING CURVE (100 -> 10,000 PHYSICAL QUBITS)",
      chartCeiling: "25 uW Single-MXC Ceiling",
      chartXAxis: "Physical Qubit Count (N)",
      chartYAxis: "15mK Heat Load (uW)",
    },
    tab04: {
      title: "GOOGLE STIM CIRCUIT & QEC AUDIT EXPORT",
      subtitle: "Generate deterministic rotated planar surface code memory circuits compatible with Stim & PyMatching, plus full JSON engineering audit reports.",
      distanceLabel: "CODE DISTANCE",
      roundsLabel: "SYNDROME ROUNDS",
      basisLabel: "MEMORY BASIS",
      noiseLabel: "CIRCUIT NOISE (p)",
      copyStim: "COPY STIM CIRCUIT",
      copied: "COPIED TO CLIPBOARD",
      downloadStim: "DOWNLOAD .STIM",
      downloadReport: "EXPORT JSON QEC REPORT",
      totalQubits: "TOTAL QUBITS",
      detectors: "DETECTORS",
      cxGates: "CX GATES",
      circuitLines: "STIM LINES",
      previewHeader: "GENERATED .STIM CIRCUIT PAYLOAD",
    },
    loadingModule: "INITIALIZING CRYOGENIC WORKBENCH MODULE...",
    footerLeft: "QUANTA QEC SURFACE v3.0 // ROTATED [[d^2, 1, d]] MWPM + 15mK CRYOSTAT TWIN",
    footerRight: "FASTAPI PYTHON 3.12 + REACT 18 THREE.JS // ZERO-TRUST STRICT CSP",
  },
  vi: {
    brandTitle: "QUANTA QEC SURFACE",
    brandSubtitle: "Mã Bề Mặt Xoay Chống Lỗi Lượng Tử, Bộ Giải Mã MWPM 3D & Mô Phỏng Tủ Lạnh 15mK",
    versionBadge: "v3.0 GOLD",
    cryoStatusTag: "MXC 15.0 mK",
    kpiCodeLabel: "MÃ BỀ MẶT",
    kpiThresholdLabel: "NGƯỠNG p_th",
    kpiLambdaLabel: "HỆ SỐ NÉN LAMBDA",
    kpiMxcLabel: "TẢI NHIỆT 15mK",
    tabs: {
      tab01: "01 // LƯỚI QUBIT 3D & GIẢI MÃ MWPM",
      tab02: "02 // NGƯỠNG LỖI & HỆ SỐ LAMBDA",
      tab03: "03 // NGÂN SÁCH NHIỆT TỦ LẠNH 15mK",
      tab04: "04 // XUẤT MẠCH STIM & BÁO CÁO QEC",
    },
    tab01: {
      viewportTitle: "LƯỚI QUBIT BỀ MẶT XOAY 3D",
      viewportHint: "Nhấn vào qubit dữ liệu để bơm nhiễu Pauli; kéo để xoay góc nhìn, cuộn để thu phóng.",
      camIso: "LATTICE ISO",
      camTop: "TOP GRID",
      camCryo: "CRYO STACK",
      clickModeLabel: "LỖI KHI NHẤN QUBIT",
      clickModeX: "X LẬT BIT",
      clickModeZ: "Z LẬT PHA",
      injectBtnPrefix: "BƠM",
      injectBtnSuffix: "NHIỄU CỔNG VẬT LÝ",
      decodeBtn: "CHẠY GIẢI MÃ MWPM",
      clearBtn: "XÓA LƯỚI",
      distanceLabel: "KHOẢNG CÁCH MÃ (d)",
      noiseRateLabel: "TỶ LỆ LỖI VẬT LÝ (p)",
      seedLabel: "HẠT GIỐNG CỐ ĐỊNH",
      nextSeed: "TIẾP",
      verdictAwaiting: "CÓ HỘI CHỨNG LỖI — NHẤN CHẠY GIẢI MÃ MWPM",
      verdictSuccess: "KHÔI PHỤC LOGIC THÀNH CÔNG — 0 HỘI CHỨNG DƯ",
      verdictFailure: "LỖI LOGIC — CHUỖI LỖI VƯỢT NGƯỠNG t = (d-1)/2",
      verdictClean: "TRẠNG THÁI SẠCH — NHẤN QUBIT HOẶC BƠM NHIỄU",
      dataQubits: "QUBIT DỮ LIỆU (d^2)",
      ancillas: "ANCILLA (d^2-1)",
      syndromeDefects: "HỘI CHỨNG LỖI",
      matchingChains: "CHUỖI GHÉP MWPM",
      residualDefects: "HỘI CHỨNG DƯ",
      logicalErrors: "LỖI LOGIC X / Z",
      ledgerTitle: "BẢNG GHÉP CẶP HỘI CHỨNG MWPM",
      ledgerEmpty: "Chưa có chuỗi ghép. Hãy bơm nhiễu vật lý hoặc nhấn qubit rồi chạy MWPM.",
      colType: "LOẠI",
      colPair: "CẶP HỘI CHỨNG",
      colWeight: "TRỌNG SỐ",
      colQubits: "QUBIT KHÔI PHỤC",
      legendData: "Qubit Dữ Liệu",
      legendXStab: "Ổn Định X",
      legendZStab: "Ổn Định Z",
      legendDefect: "Hội Chứng Lỗi",
      legendChain: "Chuỗi Sửa MWPM",
      rendererWebgl: "WEBGL 3D TRỰC TIẾP",
      rendererSvg: "SVG TƯƠNG TÁC DỰ PHÒNG",
      motionPause: "TẠM DỪNG",
      motionResume: "CHẠY",
      resetCam: "ĐẶT LẠI CAM",
    },
    shortcuts: {
      triggerLabel: "PHÍM ?",
      title: "PHÍM TẮT ĐIỀU KHIỂN STUDIO",
      closeLabel: "ESC",
      tabsDesc: "Chuyển đổi 4 thẻ làm việc",
      spaceDesc: "Chạy / Tạm dừng nhịp 3D",
      resetDesc: "Đặt lại góc nhìn 3D mượt",
      langDesc: "Đổi ngôn ngữ EN / VI",
      helpDesc: "Bật / Tắt bảng phím tắt",
    },
    tab02: {
      title: "NGƯỠNG LỖI & HỆ SỐ NÉN LỖI WILLOW LAMBDA",
      subtitle: "Quy luật suy giảm lỗi logic p_L = 0.1 * (p / p_th)^((d + 1) / 2) giao nhau chính xác tại p_th = 1.0%.",
      probeLabel: "ĐIỂM ĐO LỖI VẬT LÝ (p)",
      regimeBelow: "DƯỚI NGƯỠNG (NÉN LỖI HÀM MŨ)",
      regimeAt: "TẠI NGƯỠNG TỚI HẠN (p = p_th)",
      regimeAbove: "TRÊN NGƯỠNG (TĂNG d LÀM XẤU p_L)",
      lambdaCardTitle: "HỆ SỐ NÉN LỖI (LAMBDA)",
      lambdaSubtext: "Mức giảm p_L mỗi khi tăng khoảng cách mã thêm +2",
      willowRef: "Tham chiếu Google Willow: Lambda = 2.14",
      chartTitle: "ĐỒ THỊ LOG-LOG NGƯỠNG MÃ BỀ MẶT (d = 3, 5, 7, 9, 11)",
      xAxisLabel: "Tỷ Lệ Lỗi Cổng Vật Lý p (%)",
      yAxisLabel: "Tỷ Lệ Lỗi Logic Mỗi Chu Kỳ p_L",
      thresholdLabel: "p_th = 1.0%",
      tableTitle: "CHI PHÍ QUBIT THEO KHOẢNG CÁCH MÃ TẠI p",
      colDist: "KHOẢNG CÁCH",
      colPhys: "VẬT LÝ / LOGIC",
      colPL: "LỖI LOGIC p_L",
      colLifetime: "CHU KỲ / LỖI",
      targetsTitle: "TÍNH KHOẢNG CÁCH MÃ CHO MỤC TIÊU CHỐNG LỖI",
      targetUnachievable: "Không khả thi trên ngưỡng p_th",
      targetQubits: "qubit vật lý / logic",
    },
    tab03: {
      title: "NGÂN SÁCH NHIỆT TỦ LẠNH PHA LOÃNG 15mK",
      subtitle: "Mô hình tải nhiệt đa tầng (4K Pulse-Tube -> 800mK Still -> 15mK Buồng Trộn) từ 100 đến 10,000 qubit vật lý.",
      qubitsLabel: "SỐ QUBIT VẬT LÝ",
      distanceLabel: "KHOẢNG CÁCH MÃ LOGIC",
      muxLabel: "HỆ SỐ GHÉP KÊNH ĐỌC",
      archLabel: "KIẾN TRÚC DÂY DẪN SIÊU LẠNH",
      archCoax: "Cáp Đồng Trục NbTi",
      archCmos: "Cryo-CMOS MUX 4K",
      archPhotonic: "Liên Kết Quang Học",
      mxcTemp: "NHIỆT ĐỘ CÂN BẰNG MXC",
      photonOcc: "MẬT ĐỘ PHOTON NHIỆT 5GHz",
      logicalCap: "SỐ QUBIT LOGIC TỐI ĐA",
      cryoModules: "SỐ TỦ LẠNH CẦN THIẾT",
      maxSingleCryo: "TỐI ĐA / 1 TỦ LẠNH",
      heatLoad: "TẢI NHIỆT",
      capacity: "CÔNG SUẤT LẠNH",
      headroom: "DƯ ĐỊA",
      utilization: "HIỆU SUẤT TẢI",
      statusNominal: "ỔN ĐỊNH",
      statusWarning: "CẬN NGƯỠNG",
      statusOverload: "QUÁ TẢI NHIỆT",
      chartTitle: "ĐƯỜNG CONG TẢI NHIỆT BUỒNG TRỘN 15mK (100 -> 10,000 QUBIT)",
      chartCeiling: "Trần 25 uW / 1 Buồng Trộn MXC",
      chartXAxis: "Số Lượng Qubit Vật Lý (N)",
      chartYAxis: "Tải Nhiệt 15mK (uW)",
    },
    tab04: {
      title: "XUẤT MẠCH GOOGLE STIM & BÁO CÁO KIỂM TOÁN QEC",
      subtitle: "Tạo mạch bộ nhớ mã bề mặt xoay chuẩn Stim & PyMatching cùng báo cáo kỹ thuật JSON đầy đủ.",
      distanceLabel: "KHOẢNG CÁCH MÃ",
      roundsLabel: "SỐ VÒNG HỘI CHỨNG",
      basisLabel: "CƠ SỞ BỘ NHỚ",
      noiseLabel: "NHIỄU MẠCH (p)",
      copyStim: "SAO CHÉP MẠCH STIM",
      copied: "ĐÃ SAO CHÉP",
      downloadStim: "TẢI FILE .STIM",
      downloadReport: "XUẤT BÁO CÁO JSON QEC",
      totalQubits: "TỔNG QUBIT",
      detectors: "BỘ PHÁT HIỆN",
      cxGates: "CỔNG CX",
      circuitLines: "DÒNG LỆNH STIM",
      previewHeader: "NỘI DUNG MẠCH .STIM ĐÃ TẠO",
    },
    loadingModule: "ĐANG KHỞI TẠO MODULE SIÊU LẠNH...",
    footerLeft: "QUANTA QEC SURFACE v3.0 // MÃ XOAY [[d^2, 1, d]] MWPM + TỦ LẠNH 15mK",
    footerRight: "FASTAPI PYTHON 3.12 + REACT 18 THREE.JS // BẢO MẬT CSP NGHIÊM NGẶT",
  },
};
