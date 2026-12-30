import assert from "node:assert/strict";
import test from "node:test";
import { familyMemberSummarySchema } from "@dayweave/contracts";
import { matchDraftAssignee, matchTransfer, prepareDraftInput, splitAdjustment } from "@dayweave/contracts/draft-assignee";

function member(displayName: string) {
  return familyMemberSummarySchema.parse({
    memberId: crypto.randomUUID(), displayName, role: "member", hasAccount: false,
  });
}

const lin = member("小林");
const yu = member("小雨");
const special = member("林(一)+");
const members = [lin, yu, special];

test("按原文明确分工匹配唯一称呼，允许无账号家人和特殊字符", () => {
  for (const text of ["明天下午四点由小林负责去超市", "小林负责接小雨", "买菜，负责人：小林。"]) {
    assert.equal(matchDraftAssignee(text, members), lin.memberId, text);
  }

  assert.equal(matchDraftAssignee("负责人: 林(一)+", members), special.memberId);
  assert.equal(matchDraftAssignee("由小林负责", [...members, member("小林")]), undefined);
  assert.equal(matchDraftAssignee("由美负责", [member("由美"), member("美")]), undefined);
});

test("只移除已匹配的末尾分工标签，无正文、重名和句内分工保留原文", () => {
  const text = "去超市买鸡蛋和牛奶，负责人：小林。";
  assert.deepEqual(prepareDraftInput(text, members), { text: "去超市买鸡蛋和牛奶", assigneeId: lin.memberId });
  assert.deepEqual(prepareDraftInput(text, [...members, member("小林")]), { text, assigneeId: undefined });

  for (const original of ["负责人：小林", "小林负责接小雨", "买菜，原负责人：小林", "买菜，负责人：小林，明早取"]) {
    assert.equal(prepareDraftInput(original, members).text, original);
  }
});

test("重叠称呼、宾语、否定或分工不明确时不预选", () => {
  for (const text of [
    "送小雨上学", "带小林的椅子", "由小林哥负责", "王小林负责买菜", "负责人：林一",
    "买菜，原负责人：小林", "买菜，候选负责人：小林", "小林负责的工作交给小雨", "由小林负责如何",
    "小林负责买菜吧", "由小林负责，后来转给小雨", "小林负责的工作",
    "由小林负责么", "小林负责买菜，或由小雨来买", "小林负责接孩子，改成小雨来接",
    "由小林负责买菜，待确认", "由小林负责？", "小林负责买菜，小雨来取", "小林负责此事可好",
    "别由小林负责", "不是小林负责", "由小林负责吗", "小林和小雨负责",
    "小林负责买菜，小雨负责接送", "小雨或由小林负责", "负责人：小林、小雨", "负责人：小林，小雨", "由新成员负责",
  ]) {
    assert.equal(matchDraftAssignee(text, members), undefined, text);
  }
});

test("仅转交给唯一明确的家人，称呼不参与改期", () => {
  for (const text of ["改到明天下午四点，交给小林", "转给小林，周三", "改由小林负责"]) {
    assert.equal(matchTransfer(text, members), lin.memberId, text);
  }

  assert.equal(matchTransfer("由美负责", [member("由美"), member("美")]), undefined);
  assert.equal(splitAdjustment("交给明天").schedule, "");
  assert.equal(matchTransfer("交给小林", [...members, member("小林")]), undefined);

  for (const text of ["交给小林，转给小雨", "交给小林或小雨", "别交给小林", "交给小林？", "交给小王", "交给小林，小雨"]) {
    assert.equal(matchTransfer(text, members), undefined, text);
  }
});
