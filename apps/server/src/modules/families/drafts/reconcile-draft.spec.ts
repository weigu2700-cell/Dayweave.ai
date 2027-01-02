import { weeklyDates } from '@dayweave/contracts/tasks';
import { shiftDay } from '@dayweave/contracts/days';
import { reconcileDraft } from './reconcile-draft.js';

it.each([
  ['2024-02-22', '下周四', '2024-02-29'],
  ['2027-01-29', '下周五', '2027-02-05'],
  ['9999-12-31', '下周五', null],
])('每周记事与草稿从 %s 起使用相同的日期边界', (today, text, next) => {
  const draft = reconcileDraft(text, today, { title: '读书', category: '其他', date: null });
  expect(draft.date).toBe(next);
  expect(weeklyDates(today, 2)).toEqual(next ? [today, next] : []);
  expect(shiftDay(today, 7)).toBe(next);
});
