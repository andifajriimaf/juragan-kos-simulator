import { spawnSync } from 'node:child_process';

const env = { ...process.env, GRAPHIFY_BACKEND: 'none', GRAPHIFY_QUERY_LOG_DISABLE: '1' };

function run(args) {
  const result = spawnSync('graphify', args, { stdio: 'inherit', env });
  if (result.error) {
    console.error('Graphify CLI unavailable. Install with: uv tool install graphifyy==0.9.132');
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(['extract', '.', '--code-only']);
run(['cluster-only', '.', '--no-label', '--no-viz']);
