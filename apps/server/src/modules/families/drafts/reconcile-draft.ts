import {
  generatedTaskDraftSchema,
  taskAdjustmentSchema,
  taskDraftSchema,
  type GeneratedTaskDraft,
  type TaskAdjustment,
} from '@dayweave/contracts';
import { splitAdjustment } from '@dayweave/contracts/draft-assignee';
import { shiftDay } from '@dayweave/contracts/days';

// 只在首个日期之后检查备选日期。到 3 号楼、2 号航站楼等属于地点。
function hasAnotherDate(rest: string) {
  const monthDay = /\d{1,2}月\d{1,2}[日号]/u;
  const dayOnly = /(?:或者?|还是|至|到|、|[-~—～])\s*\d{1,2}(?:日|号(?!楼|航站楼|线|门|口|站))/u;
  return monthDay.test(rest) || dayOnly.test(rest);
}

function resolveMonthDay(text: string, today: string, suggestion: string | null, explicit: RegExpExecArray) {
  const [, year, monthWithYear, monthOnly, day, marker] = explicit;
  const month = monthWithYear ?? monthOnly;

  if (!month || !day) {
    return null;
  }

  const monthDay = month.padStart(2, '0') + '-' + day.padStart(2, '0');
  const rest = text.slice(explicit.index + explicit[0].length);

  if (hasAnotherDate(rest) || /农历|阴历/u.test(text)) {
    return null;
  }

  if (year) {
    return year + '-' + monthDay;
  }

  const prefix = text.slice(0, explicit.index);

  // “1 月 2 日”可独立推算年份，“明年 1 月 2 日”仍需保留原文的年份限定。
  if (marker && !/年\s*$/u.test(prefix)) {
    const localYear = Number(today.slice(0, 4));
    const targetYear = monthDay < today.slice(5) ? localYear + 1 : localYear;
    const candidate = String(targetYear).padStart(4, '0') + '-' + monthDay;
    return taskDraftSchema.shape.date.safeParse(candidate).data ?? null;
  }

  const candidate = suggestion && suggestion.slice(0, 4) + '-' + monthDay;
  return candidate && candidate >= today ? candidate : null;
}

// 本机小模型可能把“后天”算错，或把“周末”擅自定成周日。
function resolveDate(text: string, today: string, suggestion: string | null) {
  const relative = /大后天|后天|明天|今天|[今明][早晚晨夜]/u.exec(text)?.[0];

  if (relative) {
    const offset = ['今天', '明天', '后天', '大后天'].indexOf(relative.replace(/[早晚晨夜]/u, '天'));
    return shiftDay(today, offset);
  }

  const weekday = /(下|本|这)?(?:周|星期|礼拜)([一二三四五六日天])/u.exec(text);

  if (weekday?.[2]) {
    const target = '一二三四五六日'.indexOf(weekday[2].replace('天', '日'));
    const current = (new Date(today).getUTCDay() + 6) % 7;
    const delta = target - current;
    const week = weekday[1];

    if (!week) {
      return shiftDay(today, (delta + 7) % 7);
    }

    return shiftDay(today, week === '下' ? delta + 7 : delta);
  }

  const explicit = /(?<!\d)(?:(\d{4})[-年/](\d{1,2})[-月/]|(\d{1,2})月)(\d{1,2})([日号]?)/u.exec(text);

  if (explicit) {
    return resolveMonthDay(text, today, suggestion, explicit);
  }

  if (/周末|星期末|礼拜末/u.test(text)) {
    return null;
  }

  const calendarDay = /[0-9一二三四五六七八九十]+[日号]/u;
  return calendarDay.test(text) ? suggestion : null;
}

const hourNames = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

const clockPattern = /(凌晨|上午|中午|下午|傍晚|晚上|早上|晚)?\s*(\d{1,2}|十[一二]?|[零一二两三四五六七八九])(?:[:：](\d{2})|点(半|\d{1,2}分?|[一三]刻|[零一二两三四五六七八九十]+分?)?)/gu;

function resolveTime(text: string, suggestion: GeneratedTaskDraft['time']) {
  // “买一点牛奶”中的数量不能遮住后面真正的钟点。
  const clock = Array.from(text.matchAll(clockPattern)).find(([, period, hour, , part]) =>
    period || hour !== '一' || part,
  );

  if (!clock?.[2]) {
    return /[0-9一二三四五六七八九十]+时/u.test(text) ? suggestion : null;
  }

  const [, period, rawHour, minutes, fraction] = clock;

  // 中文分钟或刻钟沿用模型的完整建议，不截断成整点。
  if (fraction && fraction !== '半' && !/^\d/u.test(fraction)) {
    return suggestion;
  }

  let hour = hourNames.indexOf(clock[2].replace('两', '二'));

  if (hour < 0) {
    hour = Number(rawHour);
  }

  if (period === '凌晨' && hour === 12) {
    hour = 0;
  }

  if (period && (/下午|傍晚|晚/u.test(period) || (period === '中午' && hour < 6)) && hour < 12) {
    hour += 12;
  }

  const minute = minutes ?? (fraction === '半' ? '30' : fraction?.replace('分', '') ?? '00');
  return String(hour).padStart(2, '0') + ':' + minute.padStart(2, '0');
}

export function reconcileDraft(text: string, today: string, draft: GeneratedTaskDraft) {
  const date = resolveDate(text, today, draft.date);
  const time = date ? resolveTime(text, draft.time) : null;
  const clock = time === null && draft.time === undefined ? undefined : time;

  // 标题省掉目的地时，优先保留原文的地点和动作。
  const trip = /[去到在]([^去到在，。；\n]{1,20}?)(?=买|接|取|还|寄|办|野餐|复诊|散步)/u.exec(text);
  const title = trip?.[1] && !draft.title.includes(trip[1]) && !/[点时]/u.test(trip[1])
    ? trip[0] + draft.title
    : draft.title;

  // 先过滤原文没有的子项，再对照补齐地点的标题，避免“接阿满”还要勾选“阿满”。
  const steps = draft.steps?.filter((item) => text.includes(item)) ?? [];
  const keepSteps = steps.length > 1 || steps.some((item) => !title.includes(item));

  return generatedTaskDraftSchema.parse({
    ...draft, title, date, time: clock, steps: keepSteps ? steps : undefined,
  });
}

// 调整已有日程时只接受一个明确目标，避免取“周一或周二”的第一项，或误用家人称呼。
export function reconcileAdjustment(text: string, today: string, suggestion: TaskAdjustment) {
  const schedule = splitAdjustment(text).schedule.replace(/^([今明])([早晚])/u, '$1天$2上');
  const day = /^(?:大后天|后天|明天|今天|[下本这]?(?:周|星期|礼拜)[一二三四五六日天]|(?:\d{4}[-年/]\d{1,2}[-月/]|\d{1,2}月)\d{1,2}[日号]?)/u.exec(schedule)?.[0];
  const clock = schedule.slice(day?.length ?? 0).trim();
  const date = day ? resolveDate(day, today, suggestion.date) : null;
  const time = resolveTime(clock, null);
  const hour = Number(time?.slice(0, 2));
  const mismatch = /^(凌晨|早上|上午)/u.test(clock) ? hour >= 12
    : clock.startsWith('中午') ? hour < 11 || hour > 14 : /^(下午|傍晚|晚)/u.test(clock) && hour <= 12;

  if ((day && !date) || (clock && (!time || mismatch || clock.match(clockPattern)?.[0] !== clock))) {
    return { date: null, time: null };
  }

  return taskAdjustmentSchema.safeParse({ date, time }).data ?? { date: null, time: null };
}
