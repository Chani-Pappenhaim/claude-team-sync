import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/entry/mcp-server.ts', 'src/entry/hook.ts', 'src/entry/wait.ts', 'src/entry/approve.ts', 'src/entry/panel.ts'],
  outDir: 'plugins/team-sync/dist',
  format: 'esm',
  platform: 'node',
  target: 'node22.19',
  deps: { alwaysBundle: [/.*/] },
  dts: false,
  clean: true,
});
