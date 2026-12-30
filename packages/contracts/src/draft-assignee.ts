import type { FamilyMemberSummary } from '@dayweave/contracts';
import type { MemberId } from '@dayweave/contracts/identifiers';

// “由”前只接受空白或时间短语，避免把其他句子里的宾语认作负责人。
const timePrefix = /^(?:今[天晚早]|明[天晚早]|后天|周[一二三四五六日末])?(?:上午|下午|晚上|中午)?(?:[零一二两三四五六七八九十\d]+(?:点半?|[:：]\d{2}))?$/u;

export function matchDraftAssignee(text: string, members: readonly FamilyMemberSummary[]) {
  return prepareDraftInput(text, members).assigneeId;
}

export function prepareDraftInput(text: string, members: readonly FamilyMemberSummary[]) {
  const input = text.trim().replace(/[。.]$/u, '');
  const label = /(?:^|[，,。；;\n])\s*负责人\s*[:：]\s*([^，,。；;\n]+)$/u.exec(input);
  const assigneeId = resolveAssignee(input, members, label?.[1]?.trim());

  // 只把已匹配的末尾标签留在本地，原文仍用于编辑和撤销。
  const task = assigneeId && label ? input.slice(0, label.index).trim() : '';
  return { text: task || text, assigneeId };
}

function resolveAssignee(
  input: string,
  members: readonly FamilyMemberSummary[],
  label: string | undefined,
): MemberId | undefined {
  const [before = '', after, repeated] = input.split('负责');
  const uncertain = /[不没别否吗呢吧么?？或]|还是|改由|取消|如何|怎样|交给|转给|候选|建议|待确认/u;

  if (after === undefined || repeated !== undefined || uncertain.test(input)) {
    return;
  }

  // 只识别末尾独立标签，或一个以分工开头的简单句。复杂交接留给人选。
  const subject = before.trim();
  const action = /^(?:去|到|在|买|接|送|带|取|还|办|做|洗|打扫|整理|准备|安排|预订|联系|照顾|收拾|清理|缴|付)/u;

  if (!label && (/[，,。；;\n]/u.test(input) || (after.trim() && !action.test(after.trim())))) {
    return;
  }

  const marker = subject.indexOf('由');
  const assigned = marker >= 0 && timePrefix.test(subject.slice(0, marker).trim())
    ? subject.slice(marker + 1).trim()
    : undefined;

  const matches = members.filter(({ displayName }) => {
    if (label) {
      return displayName === label;
    }

    return displayName === subject || displayName === assigned;
  });

  return matches.length === 1 ? matches[0]?.memberId : undefined;
}

// 拆开时间和转交，避免把家人的称呼（例如“明天”）当作日期。
export function splitAdjustment(text: string) {
  const clauses = text.trim().replace(/[。.！!]$/u, '').split(/\s*[,，。;；\n]\s*/u);
  const prefix = /^(?:请|帮我)?(?:改到|改为|调整到|调到|改成|安排到|推迟到|提前到|挪到|移到)/u;
  const calendar = /^[\s\d:：/年月日号中大今明后天早晚晨夜上下本这周末星期礼拜午凌傍点时分半刻零一二两三四五六七八九十-]+$/u;
  let name: string | undefined;
  let alternative: string | undefined;
  let schedule = '';

  for (const clause of clauses) {
    const target = clause.replace(prefix, '').trim();
    const transfer = /^(?:交给|转给|负责人\s*[:：])\s*(.+)$|^改?由\s*(.+?)\s*负责$/u.exec(clause);

    if (!name && transfer && !/[?？或、]|还是/u.test(clause)) {
      name = transfer[1] ?? transfer[2];
      alternative = clause.startsWith('由') ? clause.slice(0, -2).trim() : undefined;
    } else if (!schedule && calendar.test(target)) {
      schedule = target;
    } else {
      return { schedule: '' };
    }
  }

  return { name, alternative, schedule };
}

export function matchTransfer(text: string, members: readonly FamilyMemberSummary[]): MemberId | undefined {
  const { name, alternative } = splitAdjustment(text);
  const matches = members.filter(({ displayName }) => displayName === name || displayName === alternative);
  return matches.length === 1 ? matches[0]?.memberId : undefined;
}
