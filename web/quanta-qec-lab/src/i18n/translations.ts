export type Lang = 'en' | 'vi';

export interface Dictionary {
  brandTitle: string;
  brandSubtitle: string;
  versionBadge: string;
  twinModeBadge: string;
  kpiCodeLabel: string;
  kpiLambdaLabel: string;
  kpiMxcLabel: string;
  kpiFidelityLabel: string;
  stage: {
    camHero: string;
    camMacro: string;
    camChandelier: string;
    camMxc: string;
    lightGold: string;
    lightViolet: string;
    lightSwitchToViolet: string;
    lightSwitchToGold: string;
    cutawayPrefix: string;
    cutOpen: string;
    cutSlice: string;
    cutShield: string;
    resetCam: string;
    motionPause: string;
    motionPlay: string;
    legendData: string;
    legendXStab: string;
    legendZStab: string;
    legendFault: string;
    legendMwpm: string;
    defectsUnit: string;
    clickPrompt: string;
    webglFallback: string;
    livingBadge: string;
    phaseCool: string;
    phasePulse: string;
    phaseDecode: string;
    phaseLock: string;
    autoCycleOn: string;
    autoCycleOff: string;
    captionCool: string;
    captionPulse: string;
    captionDecode: string;
    captionLock: string;
    soundOff: string;
    soundOn: string;
    soundAria: string;
    tourBtn: string;
    tourActivePrefix: string;
    tourExit: string;
    tourStop1: string;
    tourStop2: string;
    tourStop3: string;
    tourStop4: string;
  };
  rail: {
    heading: string;
    clickFaultLabel: string;
    faultX: string;
    faultZ: string;
    faultY: string;
    injectNoise: string;
    runDecoder: string;
    clearLattice: string;
    distanceLabel: string;
    noiseRateLabel: string;
    seedLabel: string;
    stepSeed: string;
    verdictAwaiting: string;
    verdictSuccess: string;
    verdictFailure: string;
    verdictClean: string;
    dataAncilla: string;
    syndromeDefects: string;
    mwpmWeight: string;
    logicalVerdict: string;
    ledgerTitle: string;
    ledgerEmpty: string;
    colType: string;
    colPair: string;
    colWeight: string;
    colQubits: string;
    wheelHint: string;
  };
  workbench: {
    sectionTitle: string;
    sectionSubtitle: string;
    tabThreshold: string;
    tabCryo: string;
    tabMonteCarlo: string;
    tabStim: string;
    decohTitle: string;
    decohSubtitle: string;
    t1Label: string;
    t2Label: string;
    cycleLabel: string;
    avgFidelity: string;
    procFidelity: string;
    cycleError: string;
    overheadTitle: string;
    fiveStageTitle: string;
    mcTitle: string;
    mcSubtitle: string;
    mcShotsLabel: string;
    mcRunBtn: string;
    mcFailures: string;
    mcSuccessRate: string;
    mcMeanDefects: string;
    mcMeanWeight: string;
    mcLoadShot: string;
    compareTitle: string;
    colDist: string;
    colOverhead: string;
    colPL: string;
    colLifetime: string;
    colCryoMods: string;
    printDossier: string;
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
    brandTitle: 'QUANTA QEC SURFACE',
    brandSubtitle: '5-Stage 15mK Dilution Cryostat & Rotated Surface-Code MWPM Studio',
    versionBadge: 'v4.0 GOLD',
    twinModeBadge: 'DETERMINISTIC TWIN',
    kpiCodeLabel: 'SURFACE CODE',
    kpiLambdaLabel: 'WILLOW LAMBDA',
    kpiMxcLabel: '15mK MXC LOAD',
    kpiFidelityLabel: 'T1/T2 FIDELITY',
    stage: {
      camHero: 'Cryo Hero',
      camMacro: 'Lattice Macro',
      camChandelier: '5-Stage Full',
      camMxc: '15mK Mixing',
      lightGold: 'Cryo Gold',
      lightViolet: 'Night Violet',
      lightSwitchToViolet: 'Night Violet',
      lightSwitchToGold: 'Cryo Gold',
      cutawayPrefix: 'Cutaway',
      cutOpen: 'Open',
      cutSlice: 'Slice',
      cutShield: 'Shield',
      resetCam: 'Reset',
      motionPause: 'Pause',
      motionPlay: 'Play',
      legendData: 'Data',
      legendXStab: 'X-Stab',
      legendZStab: 'Z-Stab',
      legendFault: 'Fault',
      legendMwpm: 'MWPM',
      defectsUnit: 'defects',
      clickPrompt: 'Click',
      webglFallback: 'WebGL2 renderer unavailable on this device.',
      livingBadge: 'LIVE LAB',
      phaseCool: '15 mK Cool',
      phasePulse: 'Microwave Pulse',
      phaseDecode: 'MWPM Decode',
      phaseLock: 'Logical Lock',
      autoCycleOn: 'Auto: On',
      autoCycleOff: 'Auto: Off',
      captionCool: 'He-3 frost settling across 5 stages at 15.0 mK',
      captionPulse: '5.24 GHz RF pulses racing down coax looms',
      captionDecode: 'Amber syndromes detected; MWPM arcs snapping',
      captionLock: '0 residual defects; emerald lock halo verified',
      soundOff: 'Sound: OFF',
      soundOn: 'Sound: ON',
      soundAria: 'Toggle Quantum Cryostat Procedural Audio Foley',
      tourBtn: 'Tour',
      tourActivePrefix: 'Tour',
      tourExit: 'Exit Tour',
      tourStop1: 'Gold Dilution Refrigerator Chandelier',
      tourStop2: 'Quantum Cryo Physicist & Control Desk',
      tourStop3: '15mK Surface Code Qubit Lattice',
      tourStop4: 'MWPM Error-Correction Core',
    },
    rail: {
      heading: 'QPU FAULT & MWPM CONTROL',
      clickFaultLabel: 'CLICK FAULT GATE',
      faultX: 'Pauli X',
      faultZ: 'Pauli Z',
      faultY: 'Pauli Y',
      injectNoise: 'Inject Noise',
      runDecoder: 'Run MWPM',
      clearLattice: 'Clear',
      distanceLabel: 'CODE DISTANCE',
      noiseRateLabel: 'GATE NOISE (p)',
      seedLabel: 'PRNG SEED',
      stepSeed: 'Next +1',
      verdictAwaiting: 'SYNDROME ACTIVE — RUN MWPM',
      verdictSuccess: 'LOGICAL PASS — 0 RESIDUAL',
      verdictFailure: 'LOGICAL ERROR — CHAIN > t',
      verdictClean: 'GROUND STATE — CLICK QUBIT',
      dataAncilla: 'QUBITS / ANCILLA',
      syndromeDefects: 'DEFECTS / RESIDUAL',
      mwpmWeight: 'MWPM WEIGHT',
      logicalVerdict: 'LOGICAL X / Z',
      ledgerTitle: 'MWPM MATCHING LEDGER',
      ledgerEmpty: 'Click any transmon qubit or Inject Noise, then Run MWPM.',
      colType: 'OP',
      colPair: 'DEFECT PAIR',
      colWeight: 'WT',
      colQubits: 'RECOVERY',
      wheelHint: 'Drag to orbit | Ctrl+Scroll or +/- to zoom | Scroll page freely',
    },
    workbench: {
      sectionTitle: 'DEEP CRYOGENIC & FAULT-TOLERANT WORKBENCH',
      sectionSubtitle: 'Willow Threshold Scaling, T1/T2 Decoherence, 5-Stage Cryostat Thermal Cascade, Monte-Carlo Replay & Stim Export',
      tabThreshold: 'Threshold & T1/T2',
      tabCryo: '5-Stage Cryostat',
      tabMonteCarlo: 'Monte-Carlo & Compare',
      tabStim: 'Stim & A4 Export',
      decohTitle: 'TRANSMON T1/T2 DECOHERENCE & OVERHEAD',
      decohSubtitle: 'Nielsen Lindblad single-qubit cycle fidelity & 5 GHz thermal photon noise at 15 mK.',
      t1Label: 'RELAXATION T1',
      t2Label: 'DEPHASING T2',
      cycleLabel: 'QEC CYCLE TIME',
      avgFidelity: 'AVG CYCLE FIDELITY',
      procFidelity: 'PROCESS FIDELITY',
      cycleError: 'EFFECTIVE p_cycle',
      overheadTitle: 'PHYSICAL-TO-LOGICAL OVERHEAD (2d^2 - 1)',
      fiveStageTitle: '5-STAGE DILUTION CHANDELIER CASCADE (50K -> 15mK)',
      mcTitle: 'SEEDED MONTE-CARLO SYNDROME REPLAY',
      mcSubtitle: 'Deterministic Mulberry32 batch decoder verifying 0 residual syndromes across consecutive shots.',
      mcShotsLabel: 'MONTE-CARLO SHOTS',
      mcRunBtn: 'Next Batch (+32)',
      mcFailures: 'LOGICAL FAILURES',
      mcSuccessRate: 'SUCCESS RATE',
      mcMeanDefects: 'MEAN DEFECTS',
      mcMeanWeight: 'MEAN MWPM WT',
      mcLoadShot: 'Load 3D',
      compareTitle: '3-DISTANCE FAULT-TOLERANT COMPARATOR',
      colDist: 'CODE',
      colOverhead: 'PHYS / LOGICAL',
      colPL: 'LOGICAL p_L',
      colLifetime: 'CYCLES / ERR',
      colCryoMods: '100L CRYO MODS',
      printDossier: 'PRINT A4 DOSSIER',
    },
    shortcuts: {
      triggerLabel: 'Keys ?',
      title: 'STUDIO KEYBOARD SHORTCUTS',
      closeLabel: 'ESC',
      tabsDesc: 'Switch deep workbench modules',
      spaceDesc: 'Play / Pause 3D microwave pulse',
      resetDesc: 'Reset 3D hero camera',
      langDesc: 'Toggle EN / VI language',
      helpDesc: 'Toggle shortcut dialog',
    },
    tab02: {
      title: 'ERROR THRESHOLD & WILLOW LAMBDA SUPPRESSION',
      subtitle: 'Analytic logical error scaling p_L = 0.1 * (p / p_th)^((d + 1) / 2) crossing cleanly at p_th = 1.0%.',
      probeLabel: 'PHYSICAL ERROR PROBE (p)',
      regimeBelow: 'BELOW THRESHOLD',
      regimeAt: 'AT THRESHOLD',
      regimeAbove: 'ABOVE THRESHOLD',
      lambdaCardTitle: 'SUPPRESSION FACTOR (LAMBDA)',
      lambdaSubtext: 'Logical error reduction per +2 step in code distance d.',
      willowRef: 'Willow Ref: 2.14x',
      chartTitle: 'LOG-LOG THRESHOLD CURVES (d = 3..11)',
      xAxisLabel: 'Physical Gate Error Rate p (%)',
      yAxisLabel: 'Logical Error Rate per Cycle p_L',
      thresholdLabel: 'p_th = 1.0%',
      tableTitle: 'DISTANCE OVERHEAD AT PROBE p',
      colDist: 'DIST',
      colPhys: 'PHYS/LOG',
      colPL: 'p_L',
      colLifetime: 'CYCLES',
      targetsTitle: 'FAULT-TOLERANT TARGET DISTANCE',
      targetUnachievable: 'Blocked above p_th',
      targetQubits: 'phys / logical',
    },
    tab03: {
      title: '15mK DILUTION REFRIGERATOR THERMAL BUDGET',
      subtitle: 'Multi-stage cryogenic heat load cascade (50K -> 4K -> 800mK -> 100mK -> 15mK) from 100 to 10,000 qubits.',
      qubitsLabel: 'PHYSICAL QUBITS',
      distanceLabel: 'LOGICAL DISTANCE',
      muxLabel: 'READOUT MUX',
      archLabel: 'WIRING ARCHITECTURE',
      archCoax: 'NbTi Coax',
      archCmos: 'Cryo-CMOS',
      archPhotonic: 'Photonic',
      mxcTemp: 'MXC TEMP',
      photonOcc: '5 GHz PHOTONS',
      logicalCap: 'LOGICAL CAPACITY',
      cryoModules: 'CRYO MODULES',
      maxSingleCryo: 'MAX / 1 CRYO',
      heatLoad: 'HEAT LOAD',
      capacity: 'CAPACITY',
      headroom: 'HEADROOM',
      utilization: 'LOAD %',
      statusNominal: 'NOMINAL',
      statusWarning: 'WARNING',
      statusOverload: 'OVERLOAD',
      chartTitle: '15mK MIXING CHAMBER SCALING (100 -> 10,000 QUBITS)',
      chartCeiling: '25 uW MXC Ceiling',
      chartXAxis: 'Physical Qubits (N)',
      chartYAxis: '15mK Load (uW)',
    },
    tab04: {
      title: 'GOOGLE STIM CIRCUIT & QEC AUDIT EXPORT',
      subtitle: 'Deterministic rotated planar surface code circuits for Stim & PyMatching, JSON audit & printable A4 dossier.',
      distanceLabel: 'CODE DISTANCE',
      roundsLabel: 'SYNDROME ROUNDS',
      basisLabel: 'BASIS',
      noiseLabel: 'NOISE (p)',
      copyStim: 'Copy Stim',
      copied: 'Copied',
      downloadStim: 'Download .stim',
      downloadReport: 'Export JSON',
      totalQubits: 'TOTAL QUBITS',
      detectors: 'DETECTORS',
      cxGates: 'CX GATES',
      circuitLines: 'STIM LINES',
      previewHeader: 'GENERATED .STIM PAYLOAD',
    },
    loadingModule: 'Loading cryogenic workbench...',
    footerLeft: 'QUANTA QEC SURFACE v4.0 // OXFORD CRYO-GOLD 5-STAGE CHANDELIER + ROTATED [[d^2,1,d]] MWPM',
    footerRight: 'FASTAPI PYTHON 3.12 + REACT 18 WEBGL2 // ZERO-TRUST STRICT CSP',
  },
  vi: {
    brandTitle: 'QUANTA QEC SURFACE',
    brandSubtitle: 'Tủ Lạnh 5 Tầng 15mK & Bộ Giải Mã Mã Bề Mặt MWPM',
    versionBadge: 'v4.0 GOLD',
    twinModeBadge: 'MÔ PHỎNG TẤT ĐỊNH',
    kpiCodeLabel: 'MÃ BỀ MẶT',
    kpiLambdaLabel: 'HỆ SỐ LAMBDA',
    kpiMxcLabel: 'TẢI 15mK MXC',
    kpiFidelityLabel: 'ĐỘ TIN CẬY T1/T2',
    stage: {
      camHero: 'Góc Chính',
      camMacro: 'Cận Lưới',
      camChandelier: 'Đèn 5 Tầng',
      camMxc: 'Buồng 15mK',
      lightGold: 'Vàng Cryo',
      lightViolet: 'Tím Đêm',
      lightSwitchToViolet: 'Tím Đêm',
      lightSwitchToGold: 'Vàng Cryo',
      cutawayPrefix: 'Mặt Cắt',
      cutOpen: 'Mở',
      cutSlice: 'Cắt',
      cutShield: 'Kín',
      resetCam: 'Đặt Lại',
      motionPause: 'Dừng',
      motionPlay: 'Chạy',
      legendData: 'Dữ Liệu',
      legendXStab: 'Ổn Định X',
      legendZStab: 'Ổn Định Z',
      legendFault: 'Lỗi',
      legendMwpm: 'MWPM',
      defectsUnit: 'hội chứng',
      clickPrompt: 'Nhấn',
      webglFallback: 'Thiết bị không hỗ trợ WebGL2.',
      livingBadge: 'THÍ NGHIỆM',
      phaseCool: 'Làm Lạnh 15 mK',
      phasePulse: 'Xung Vi Sóng Qubit',
      phaseDecode: 'Giải Mã Lỗi Bề Mặt',
      phaseLock: 'Khóa Qubit Logic',
      autoCycleOn: 'Tự Động: Bật',
      autoCycleOff: 'Tự Động: Tắt',
      captionCool: 'Sương Heli-3 ổn định 5 tầng lạnh tại 15.0 mK',
      captionPulse: 'Xung vi sóng 5.24 GHz truyền dọc cáp đồng trục',
      captionDecode: 'Hội chứng hổ phách lóe sáng; cung MWPM khôi phục',
      captionLock: '0 hội chứng dư; vòng khóa lục bảo đã xác thực',
      soundOff: 'Âm: TẮT',
      soundOn: 'Âm: BẬT',
      soundAria: 'Bật tắt âm thanh mô phỏng tủ lạnh lượng tử 15mK',
      tourBtn: 'Tham Quan',
      tourActivePrefix: 'Tour',
      tourExit: 'Thoát Tour',
      tourStop1: 'Đèn Chùm Tủ Lạnh Pha Loãng Vàng 5 Tầng',
      tourStop2: 'Nhà Vật Lý Siêu Lạnh & Bàn Điều Khiển',
      tourStop3: 'Lưới Qubit Mã Bề Mặt 15mK',
      tourStop4: 'Lõi Sửa Lỗi Lượng Tử MWPM',
    },
    rail: {
      heading: 'ĐIỀU KHIỂN LỖI & GIẢI MÃ',
      clickFaultLabel: 'CHỌN LỖI KHI NHẤN',
      faultX: 'Pauli X',
      faultZ: 'Pauli Z',
      faultY: 'Pauli Y',
      injectNoise: 'Bơm Nhiễu',
      runDecoder: 'Giải Mã',
      clearLattice: 'Xóa Lưới',
      distanceLabel: 'KHOẢNG CÁCH MÃ',
      noiseRateLabel: 'NHIỄU CỔNG (p)',
      seedLabel: 'HẠT GIỐNG',
      stepSeed: 'Tiếp +1',
      verdictAwaiting: 'CÓ HỘI CHỨNG — CHẠY MWPM',
      verdictSuccess: 'KHÔI PHỤC TỐT — 0 DƯ',
      verdictFailure: 'LỖI LOGIC — CHUỖI > t',
      verdictClean: 'TRẠNG THÁI SẠCH — NHẤN QUBIT',
      dataAncilla: 'QUBIT / ANCILLA',
      syndromeDefects: 'HỘI CHỨNG / DƯ',
      mwpmWeight: 'TRỌNG SỐ MWPM',
      logicalVerdict: 'LOGIC X / Z',
      ledgerTitle: 'BẢNG GHÉP CẶP MWPM',
      ledgerEmpty: 'Nhấn qubit trên chip hoặc Bơm Nhiễu rồi bấm Giải Mã.',
      colType: 'LOẠI',
      colPair: 'CẶP LỖI',
      colWeight: 'WT',
      colQubits: 'KHÔI PHỤC',
      wheelHint: 'Kéo để xoay | Ctrl+Cuộn hoặc +/- thu phóng | Cuộn trang tự do',
    },
    workbench: {
      sectionTitle: 'BÀN KỸ THUẬT SIÊU LẠNH & CHỐNG LỖI',
      sectionSubtitle: 'Ngưỡng Willow, T1/T2, Ngân Sách Nhiệt 5 Tầng, Monte-Carlo & Xuất Mạch Stim',
      tabThreshold: 'Ngưỡng & T1/T2',
      tabCryo: 'Tủ Lạnh 5 Tầng',
      tabMonteCarlo: 'Monte-Carlo',
      tabStim: 'Stim & In A4',
      decohTitle: 'SUY GIẢM T1/T2 & CHI PHÍ QUBIT',
      decohSubtitle: 'Độ tin cậy chu kỳ Lindblad Nielsen & nhiễu photon nhiệt 5 GHz tại 15 mK.',
      t1Label: 'THỜI GIAN T1',
      t2Label: 'THỜI GIAN T2',
      cycleLabel: 'CHU KỲ QEC',
      avgFidelity: 'ĐỘ TIN CẬY TB',
      procFidelity: 'ĐỘ TIN CẬY QT',
      cycleError: 'LỖI p_cycle',
      overheadTitle: 'TỶ LỆ QUBIT VẬT LÝ / LOGIC (2d^2 - 1)',
      fiveStageTitle: 'THÁP TẢI NHIỆT 5 TẦNG (50K -> 15mK)',
      mcTitle: 'MÔ PHỎNG MONTE-CARLO HỘI CHỨNG',
      mcSubtitle: 'Lô giải mã tất định Mulberry32 kiểm chứng 0 hội chứng dư trên từng mẫu.',
      mcShotsLabel: 'SỐ MẪU',
      mcRunBtn: 'Lô Kế (+32)',
      mcFailures: 'SỐ LỖI LOGIC',
      mcSuccessRate: 'TỶ LỆ ĐẠT',
      mcMeanDefects: 'HỘI CHỨNG TB',
      mcMeanWeight: 'TRỌNG SỐ TB',
      mcLoadShot: 'Nạp 3D',
      compareTitle: 'SO SÁNH 3 KHOẢNG CÁCH MÃ',
      colDist: 'MÃ',
      colOverhead: 'VL / LOGIC',
      colPL: 'p_L',
      colLifetime: 'CHU KỲ',
      colCryoMods: 'TỦ / 100L',
      printDossier: 'IN HỒ SƠ A4',
    },
    shortcuts: {
      triggerLabel: 'Phím ?',
      title: 'PHÍM TẮT ĐIỀU KHIỂN STUDIO',
      closeLabel: 'ESC',
      tabsDesc: 'Chuyển module phân tích bên dưới',
      spaceDesc: 'Chạy / Dừng nhịp vi sóng 3D',
      resetDesc: 'Đặt lại góc nhìn 3D chính',
      langDesc: 'Đổi ngôn ngữ EN / VI',
      helpDesc: 'Bật / Tắt bảng phím tắt',
    },
    tab02: {
      title: 'NGƯỠNG LỖI & HỆ SỐ NÉN WILLOW LAMBDA',
      subtitle: 'Quy luật suy giảm lỗi logic p_L = 0.1 * (p / p_th)^((d + 1) / 2) giao nhau tại p_th = 1.0%.',
      probeLabel: 'ĐIỂM ĐO LỖI VẬT LÝ (p)',
      regimeBelow: 'DƯỚI NGƯỠNG',
      regimeAt: 'TẠI NGƯỠNG',
      regimeAbove: 'TRÊN NGƯỠNG',
      lambdaCardTitle: 'HỆ SỐ NÉN LỖI (LAMBDA)',
      lambdaSubtext: 'Mức giảm p_L mỗi khi tăng khoảng cách mã +2.',
      willowRef: 'Willow: 2.14x',
      chartTitle: 'ĐỒ THỊ LOG-LOG NGƯỠNG LỖI (d = 3..11)',
      xAxisLabel: 'Tỷ Lệ Lỗi Vật Lý p (%)',
      yAxisLabel: 'Tỷ Lệ Lỗi Logic Mỗi Chu Kỳ p_L',
      thresholdLabel: 'p_th = 1.0%',
      tableTitle: 'CHI PHÍ QUBIT TẠI ĐIỂM ĐO p',
      colDist: 'MÃ d',
      colPhys: 'VL/LOGIC',
      colPL: 'p_L',
      colLifetime: 'CHU KỲ',
      targetsTitle: 'MỤC TIÊU CHỐNG LỖI LOGIC',
      targetUnachievable: 'Chặn trên p_th',
      targetQubits: 'vật lý / logic',
    },
    tab03: {
      title: 'NGÂN SÁCH NHIỆT TỦ LẠNH PHA LOÃNG 15mK',
      subtitle: 'Tải nhiệt 5 tầng (50K -> 4K -> 800mK -> 100mK -> 15mK) từ 100 đến 10,000 qubit.',
      qubitsLabel: 'SỐ QUBIT VẬT LÝ',
      distanceLabel: 'KHOẢNG CÁCH MÃ',
      muxLabel: 'GHÉP KÊNH MUX',
      archLabel: 'KIẾN TRÚC DÂY DẪN',
      archCoax: 'Cáp NbTi',
      archCmos: 'Cryo-CMOS',
      archPhotonic: 'Quang Học',
      mxcTemp: 'NHIỆT MXC',
      photonOcc: 'PHOTON 5GHz',
      logicalCap: 'QUBIT LOGIC',
      cryoModules: 'SỐ TỦ LẠNH',
      maxSingleCryo: 'TỐI ĐA / 1 TỦ',
      heatLoad: 'TẢI NHIỆT',
      capacity: 'CÔNG SUẤT',
      headroom: 'DƯ ĐỊA',
      utilization: 'TẢI %',
      statusNominal: 'ỔN ĐỊNH',
      statusWarning: 'CẬN NGƯỠNG',
      statusOverload: 'QUÁ TẢI',
      chartTitle: 'ĐƯỜNG CONG TẢI NHIỆT 15mK (100 -> 10,000 QUBIT)',
      chartCeiling: 'Trần 25 uW MXC',
      chartXAxis: 'Số Qubit Vật Lý (N)',
      chartYAxis: 'Tải 15mK (uW)',
    },
    tab04: {
      title: 'XUẤT MẠCH GOOGLE STIM & HỒ SƠ KIỂM TOÁN',
      subtitle: 'Tạo mạch mã bề mặt chuẩn Stim & PyMatching, báo cáo JSON và hồ sơ kiến trúc A4.',
      distanceLabel: 'KHOẢNG CÁCH MÃ',
      roundsLabel: 'SỐ VÒNG HỘI CHỨNG',
      basisLabel: 'CƠ SỞ',
      noiseLabel: 'NHIỄU (p)',
      copyStim: 'Sao Chép Stim',
      copied: 'Đã Chép',
      downloadStim: 'Tải .stim',
      downloadReport: 'Xuất JSON',
      totalQubits: 'TỔNG QUBIT',
      detectors: 'BỘ PHÁT HIỆN',
      cxGates: 'CỔNG CX',
      circuitLines: 'DÒNG STIM',
      previewHeader: 'NỘI DUNG MẠCH .STIM',
    },
    loadingModule: 'Đang tải bàn kỹ thuật siêu lạnh...',
    footerLeft: 'QUANTA QEC SURFACE v4.0 // TỦ LẠNH 5 TẦNG VÀNG CRYO + MÃ XOAY [[d^2,1,d]] MWPM',
    footerRight: 'FASTAPI PYTHON 3.12 + REACT 18 WEBGL2 // BẢO MẬT CSP NGHIÊM NGẶT',
  },
};
