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
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes('ProjectDocsDrawer') &&
            !dep.includes('workbench-deep') &&
            !dep.includes('postprocessing'),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          const n = id.split('\\').join('/');
          if (
            n.includes('node_modules/three/examples/jsm/postprocessing') ||
            n.includes('node_modules/three/examples/jsm/shaders')
          ) {
            return 'postprocessing';
          }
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
            n.includes('/src/components/ProjectDocsDrawer') ||
            n.includes('/docs/')
          ) {
            return 'ProjectDocsDrawer';
          }
          if (
            n.includes('/src/graphics/') ||
            n.includes('/src/engine/cryoChandelierScene') ||
            n.includes('/src/engine/livingQuantumActors') ||
            n.includes('/src/engine/quantumActivityDirector') ||
            n.includes('/src/engine/quantumGuidedTour') ||
            n.includes('/src/engine/qecEngine') ||
            n.includes('/src/engine/cryoEngine') ||
            n.includes('/src/engines/quantumAudioFoley') ||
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
