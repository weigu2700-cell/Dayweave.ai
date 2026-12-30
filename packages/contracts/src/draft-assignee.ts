import type { FamilyMemberSummary } from '@dayweave/contracts';
import type { MemberId } from '@dayweave/contracts/identifiers';

// “由”前只接受空白或时间短语，避免把其他句子里的宾语认作负责人。
const timePrefix = /^(?:今[天晚早]|明[天晚早]|后天|周[一二三四五六日末])?(?:上午|下午|晚上|中午)?(?:[零一二两三四五六七八九十\d]+(?:点半?|[:：]\d{2}))?$/u;

export function matchDraftAssignee(
  text: string,
  members: readonly FamilyMemberSummary[],
): MemberId | undefined {
  const input = text.trim().replace(/[。.]$/u, '');
  const [before, after, repeated] = input.split('负责');
  const uncertain = /[不没别否吗呢吧么?？或]|还是|改由|取消|如何|怎样|交给|转给|候选|建议|待确认/u;

  if (after === undefined || repeated !== undefined || uncertain.test(input)) {
    return;
  }

  // 只识别末尾独立标签，或一个以分工开头的简单句。复杂交接留给人选。
  const label = /(?:^|[，,。；;\n])\s*负责人\s*[:：]\s*([^，,。；;\n]+)$/u.exec(input);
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
      return displayName === label[1].trim();
    }

    return displayName === subject || displayName === assigned;
  });

  return matches.length === 1 ? matches[0].memberId : undefined;
}
