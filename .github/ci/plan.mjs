import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const sensitive = /auth|session|login|member|invit|permission|access|secur|share|ownership|guard|(?<!design-)token|privacy|tenant|policy|migration|schema/i;

export function select(files) {
  const jobs = new Set();
  if (!files.length) return ['full'];
  for (const file of files) {
    if (/^(docs\/.+|(?:.*\/)?README(\.[\w-]+)?|CONTRIBUTING(\.[\w-]+)?)\.md$/.test(file)) continue;
    if (sensitive.test(file) || /\/(package\.json$|tests?\/|[^/]+\.config\.)/.test(file)) return ['full'];
    if (file.startsWith('apps/mobile/')) jobs.add('mobile');
    else if (file.startsWith('apps/desktop/')) jobs.add('desktop');
    else if (/^apps\/web\/(src|public)\//.test(file)) jobs.add('web').add('smoke');
    else if (/^apps\/server\/src\/modules\/(health|personal-goals|personal-plans|families\/(tasks|notes|polls|drafts))\//.test(file)) {
      jobs.add('server');
    } else if (/^packages\/(ui|design-tokens|i18n)\/src\//.test(file)) {
      jobs.add('web').add('smoke').add('desktop').add('mobile');
    } else if (/^packages\/workspace\/src\/(styles|features\/.+\/components)\//.test(file)) {
      jobs.add('web').add('smoke').add('desktop');
    } else return ['full'];
  }
  return jobs.size && files.length > 20 ? ['full'] : [...jobs];
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const api = path => JSON.parse(execFileSync('gh', ['api', 'repos/{owner}/{repo}/' + path],
  { encoding: 'utf8', timeout: 15000 }));
const runs = query => api('actions/workflows/ci.yml/runs?status=success&' + query).workflow_runs;

// 同时匹配基线和 PR 合成合并树，避免复用旧基线或处理冲突之前的结果。
export function verified(event, tree, read = api, list = runs) {
  const pr = read('commits/' + event.after + '/pulls').find(p =>
    p.merged_at && p.merge_commit_sha === event.after && p.base.ref === 'main');
  if (!pr) return false;
  return list('event=pull_request&head_sha=' + pr.head.sha).some(run =>
    read('actions/runs/' + run.id + '/jobs').jobs.some(job =>
      job.name === `Policy ${event.before} ${tree}` && job.conclusion === 'success'));
}

export function plan(name, event, tree, list = runs) {
  if (name === 'schedule') {
    return list('event=schedule&head_sha=' + process.env.GITHUB_SHA).length ? [] : ['full'];
  }
  if (name === 'pull_request') {
    if (event.pull_request.labels.some(label => label.name === 'full-e2e')) return ['full'];
  } else if (name === 'push' && event.ref === 'refs/heads/main') {
    if (event.forced) return ['full'];
    if (verified(event, tree)) return ['verified'];
  } else return ['full'];

  // PR 使用合成合并提交对比第一父提交，push 则覆盖整批提交。重命名检查新旧路径。
  const base = name === 'pull_request' ? 'HEAD^1' : event.before;
  const range = ['--no-renames', base, 'HEAD', '--'];
  const files = git('diff', '--name-only', '-z', ...range).split('\0').slice(0, -1);
  const jobs = select(files);
  if (!jobs.length || jobs.includes('full')) return jobs;
  const patch = git('diff', '--no-ext-diff', '-U0', ...range);
  const changes = patch.split('\n').filter(line => /^[+-]/.test(line) && !/^(---|\+\+\+) /.test(line));
  // 普通文件里也可能修改授权逻辑。大范围重构或权限变动均提升至完整回归。
  if (changes.length > 300 || changes.some(line => /permission|session|isOwner|familyId|userId|guard|role\b|授权|权限/i.test(line))) {
    return ['full'];
  }
  return jobs;
}

if (import.meta.main) {
  const tree = git('rev-parse', 'HEAD^{tree}').trim();
  let jobs = ['full'];
  try {
    jobs = plan(process.env.GITHUB_EVENT_NAME, JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')), tree);
  } catch {
    console.warn('::warning::无法确认变更范围或历史验证结果，执行完整回归');
  }
  console.log('CI:', jobs.join(', ') || '无需应用检查');
  appendFileSync(process.env.GITHUB_OUTPUT, `tree=${tree}\njobs=${jobs.join(',')}\n`);
}
