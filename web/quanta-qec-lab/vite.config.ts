import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split('\\').join('/');
          if (n.includes('node_modules/three')) {
            return 'vendor-three';
          }
          if (
            n.includes('node_modules/react') ||
            n.includes('node_modules/react-dom') ||
            n.includes('node_modules/scheduler')
          ) {
            return 'vendor-react';
          }
          if (
            n.includes('/src/graphics/') ||
            n.includes('/src/engine/cryoChandelierScene') ||
            n.includes('/src/engine/livingQuantumActors') ||
            n.includes('/src/engine/quantumActivityDirector') ||
            n.includes('/src/components/QuantumCryoStage3D')
          ) {
            return 'graphics-aaa';
          }
          if (
            n.includes('/src/components/DeepWorkbench') ||
            n.includes('/src/components/Tab02ThresholdLab') ||
            n.includes('/src/components/Tab03CryostatLab') ||
            n.includes('/src/components/Tab04StimExportLab') ||
            n.includes('/src/engine/stimExporter')
          ) {
            return 'workbench-deep';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
