import assert from 'node:assert/strict';
import test from 'node:test';
import { plan, select, verified } from './plan.mjs';

test('按端合并范围，文档不触发应用测试', () => {
  assert.deepEqual(select(['README.zh-CN.md', 'docs/a.md', 'apps/server/README.md']), []);
  assert.deepEqual(select(['apps/web/src/app/page.tsx']), ['web', 'smoke']);
  assert.deepEqual(select(['apps/mobile/app/x.tsx', 'apps/desktop/src/main.ts']), ['mobile', 'desktop']);
  assert.deepEqual(select(['apps/server/src/modules/health/a.ts']), ['server']);
  assert.deepEqual(select(['packages/ui/src/a.ts']), ['web', 'smoke', 'desktop', 'mobile']);
});

test('未知、敏感、跨端核心和大量改动执行全量', () => {
  for (const file of ['unknown', 'apps/desktop/test/hidden.ts', 'bun.lock', '.github/workflows/ci.yml', 'packages/contracts/src/a.ts',
    'apps/server/src/modules/auth/a.ts', 'apps/server/src/database/a.ts', 'apps/web/src/SessionRoot.tsx']) {
    assert.deepEqual(select(['README.md', file]), ['full']);
  }
  assert.deepEqual(select([]), ['full']);
  assert.deepEqual(select(Array(21).fill('apps/web/src/a.ts')), ['full']);
  assert.deepEqual(plan('workflow_dispatch', {}), ['full']);
  assert.deepEqual(plan('push', { ref: 'refs/tags/v1' }), ['full']);
  assert.deepEqual(plan('pull_request', { pull_request: { labels: [{ name: 'full-e2e' }] } }), ['full']);
});

test('合并去重必须匹配成功的 PR 检查、基线和代码树', () => {
  const event = { before: 'base', after: 'merge' };
  const pr = { merged_at: 'today', merge_commit_sha: 'merge', base: { ref: 'main' }, head: { sha: 'head' } };
  const check = (name, conclusion) => verified(event, 'tree',
    path => path.endsWith('/pulls') ? [pr] : { jobs: [{ name, conclusion }] }, () => [{ id: 1 }]);
  assert.ok(check('Policy base tree', 'success'));
  assert.ok(!check('Policy other tree', 'success'));
  assert.ok(!check('Policy base other', 'success'));
  assert.ok(!check('Policy base tree', 'failure'));
  assert.ok(!verified(event, 'tree', () => []));
});

test('相同提交只有定时回归成功后才可跳过，手动执行始终全量', () => {
  assert.deepEqual(plan('schedule', {}, '', () => []), ['full']);
  assert.deepEqual(plan('schedule', {}, '', () => [{ id: 1 }]), []);
  assert.deepEqual(plan('workflow_dispatch', {}, '', () => [{ id: 1 }]), ['full']);
});
