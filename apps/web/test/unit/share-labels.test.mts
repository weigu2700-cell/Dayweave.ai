import assert from "node:assert/strict";
import test from "node:test";
import { createInstance } from "i18next";
import { familyIdSchema, memberIdSchema } from "@dayweave/contracts/identifiers";
import { planSharing } from "@dayweave/contracts/personal-plans";
import { audienceKey, recipientLabels, scopeLabel } from "../../../../packages/workspace/src/features/personal/utils/shareLabels.ts";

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

test("单个分享对象无需编号，任一方重新入户后旧授权选择失效", () => {
  const person = {
    familyId: familyIdSchema.parse(crypto.randomUUID()), familyName: "春日小屋",
    senderId: memberIdSchema.parse(crypto.randomUUID()), senderName: "小林",
    recipientId: memberIdSchema.parse(crypto.randomUUID()), recipientName: "小满",
  };
  assert.equal(recipientLabels([person]).get(person.recipientId), "春日小屋 · 小满");
  const selected = audienceKey(person);
  assert.equal(audienceKey({ ...person, recipientName: "小月" }), selected);
  assert.notEqual(audienceKey({ ...person, senderId: memberIdSchema.parse(crypto.randomUUID()) }), selected);
  assert.notEqual(audienceKey({ ...person, recipientId: memberIdSchema.parse(crypto.randomUUID()) }), selected);
});
