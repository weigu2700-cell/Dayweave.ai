import assert from "node:assert/strict";
import test from "node:test";
import { createInstance } from "i18next";
import { planSharing } from "@dayweave/contracts/personal-plans";
import { recipientLabels, scopeLabel } from "../../../../packages/workspace/src/features/personal/utils/shareLabels.ts";

test("分享对象按规范化名称消歧，编号覆盖全名单且不改变原有顺序", () => {
  const { people } = planSharing.parse({
    plans: [], received: [],
    people: [
      ["Ａ  家", "小雨", "12345678-abcd"],
      ["B家", "阿林", "12345678-abce"],
      ["A 家", "小雨", "01234567-aaaa"],
      ["C家", "＃1", "12345678-bbbb"],
    ].map(([familyName, recipientName, prefix]) => ({
      familyName, recipientName, familyId: crypto.randomUUID(), senderId: crypto.randomUUID(),
      senderName: "本人", recipientId: prefix + "-4000-8000-000000000000",
    })),
  });
  const names = recipientLabels(people);
  assert.deepEqual(people.map((person) => names.get(person.recipientId)), [
    "A 家 · 小雨 #12345678-abcd", "B家 · 阿林", "A 家 · 小雨 #01234567", "C家 · #1 #12345678-b",
  ]);

  const remaining = recipientLabels(people.slice(1));
  assert.equal(remaining.get(people[2].recipientId), "A 家 · 小雨");
  assert.equal(remaining.has(people[0].recipientId), false);
});

test("分享范围按字段顺序显示，只有忙闲分享在清空时间时提示终止", async () => {
  const key = await createInstance().init({ lng: "cimode" });
  assert.equal(scopeLabel({ mode: "busy" }, key), "shareBusyOnly");
  assert.equal(scopeLabel({ mode: "busy" }, key, false), "busyEnds");
  assert.equal(scopeLabel({
    mode: "details", completed: true, schedule: false, title: true,
  }, key, false), "title · shareCompletion");
});
