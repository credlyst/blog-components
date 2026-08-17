import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  // Both, because Lovable's two stacks resolve differently: TanStack Start is
  // ESM throughout, and a legacy Vite project's tooling can still reach for CJS.
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: 'es2020',
  // React stays external — bundling it would give the host site two copies and
  // hooks would throw. It is a peer dependency for the same reason.
  external: ['react', 'react-dom', 'react/jsx-runtime'],
})
