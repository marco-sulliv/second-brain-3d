import esbuild from 'esbuild';
await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, format: 'cjs', target: 'es2020', minify: true,
  external: ['obsidian', 'electron'], outfile: 'main.js', logLevel: 'info' });
