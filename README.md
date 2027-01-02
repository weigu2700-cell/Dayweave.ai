![DayWeave.ai](docs/assets/dayweave.png)

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a>
</p>

<h1 align="center">Your own routines, your family’s plans</h1>

<p align="center">
  Keep personal plans private and take turns with family tasks.<br>
  <strong>Local desktop demo · No account needed · Simulated AI</strong>
</p>

<p align="center">
  <a href="#try-dayweave">Demo</a> · <a href="#the-family-dashboard">Features</a> · <a href="#product-vision">Vision</a> · <a href="#architecture">Architecture</a> · <a href="docs/development.md">Docs</a>
</p>

![Family dashboard with task cards, assignees, checklists, a daily summary, a calendar and a shared note](docs/assets/family-desk.en.png)

_Local demo with sample data._

## Try DayWeave

1. [Install the dependencies](docs/development.md#run-locally).
2. Run `bun run demo` from the repository root and open the [local demo](http://127.0.0.1:4317/).
3. Claim the parcel or check off milk on the shopping list. Refresh to reset.

<details>
<summary>Sign in to try personal plans and family collaboration</summary>

Stop the demo with Ctrl+C first. The full preview runs on your computer and sends sign-in codes to a local test inbox.

1. Follow the [local setup guide](docs/development.md#run-locally) and sign in with a test email address.
2. Add a private plan, or create a family and invite someone with a code.

In Settings, choose English, Simplified Chinese, or your browser language. Your choice syncs across signed-in sessions. Demo preferences stay in this browser. Tasks and notes stay in their original language.

</details>

## The family dashboard

**Who’s on pickup at 4:30?** Lin has it covered. Chen is shopping for dinner. You can pick up the parcel on your way home.

<p align="center">
  <img src="docs/assets/shopping.en.png" width="350" alt="Dinner shopping with Chen. One of four items is in the basket.">
</p>

## From a sentence to a task

> Buy milk and bread tomorrow

Select **AI draft**, check the date and category, then assign the task to Chen. **Your family sees it after you confirm.**

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/task-draft.en.png">
  <img src="docs/assets/task-demo.en.gif" alt="A simulated AI draft for tomorrow’s groceries, assigned to Chen and confirmed on the next day’s board">
</picture>

Simulated AI · [View still image](docs/assets/task-draft.en.png)

<details>
<summary>What does the AI see? Can I use DayWeave without it?</summary>

You can add, edit and check off tasks by hand. AI drafts require a separately configured local model. For a new draft, the model receives the text you submit, the local date and instructions for creating the draft. DayWeave doesn’t attach your family name, member list or other tasks. The demo uses a simulated response.

For now, use Chinese with the local model.

</details>

## Common questions

<details>
<summary>What stays private?</summary>

- **Personal plans** are private by default. Start in Today without creating a family. Add, reschedule, complete or reopen a plan.
- **Preview before sharing.** Give each person read-only access to a busy time or selected details. Changes sync automatically. Stop sharing at any time.
- **Undo** the last quick action. Only you can restore a deleted plan within 30 days, with its completion status intact.
- **Personal goals** are private. In the Web workspace, enter a name, estimated duration and optional deadline. Track total minutes, correct earlier entries or log time beyond the estimate.

</details>

<details>
<summary>Who sees family tasks and when do changes appear?</summary>

Everyone in the family can read saved family tasks and the shared note, regardless of the assignee.

While visible, the signed-in family dashboard refreshes when it receives a change notification, every 30 seconds, and when you return. Offline data may be stale. The dashboard clears family content when it detects that access has ended.

</details>

<details>
<summary>Family calendar: week and member views</summary>

Open the calendar below Home. Tasks can have an optional end time on the same day.

**Week** · Spot busy days. Hover over overlapping tasks to see their time slots.

![Weekly calendar with overlapping plans on Wednesday afternoon](docs/assets/calendar-week.en.png)

**By member** · Compare one day across the family. Red stripes mark the half hour when Lin’s meeting overlaps with school pickup.

![Schedules by member showing Lin’s conflict from 16:30 to 17:00](docs/assets/calendar-members.en.png)

</details>

<details>
<summary>How do I hand off tasks and check for conflicts?</summary>

**Assign directly** for an immediate change. **Request a handoff** to keep the current person responsible until the recipient accepts that occurrence.

**Family inbox** shows handoff requests and replies in the signed-in Web and desktop apps. Reading a message leaves responsibility unchanged. Open the request to accept or decline. You also see when another member assigns you a task, removes you as assignee or changes a single appointment. Each update shows whether you are still responsible.

**Overlap alerts** flag unfinished tasks assigned to the same person when their time ranges overlap. Check before creating a task or requesting or accepting a handoff. Weekly alerts follow each turn and don’t block saving.

</details>

<details>
<summary>How do we take turns with weekly chores?</summary>

- For a dated family task, preview 2–12 weekly occurrences before adding them. Each has its own checklist. Editing, completing or removing one leaves the rest unchanged.
- Choose **Rotate assignees** to take turns in the order you select. If someone leaves, their tasks become unassigned and everyone else keeps their turns.
- In a weekly task, change or clear the time for this and following occurrences or the entire series. Review each date before saving. Edited occurrences start unchecked. You can undo the last edit on this page. Before saving, each selected occurrence shows the assignee’s other unfinished tasks at the new time. You can still save.

</details>

<details>
<summary>How do we vote on a date for an outing?</summary>

In Family polls, propose 2–6 dates, vote for one and change your vote until the creator or family owner closes the poll. Members see totals and their own choice.

After voting closes, the creator or family owner can turn a winning date into one shared outing. Choose among tied dates before confirming.

</details>

<details>
<summary>How do I reschedule, edit a checklist or restore a task?</summary>

**Overdue** groups unfinished tasks dated before today by category, using your device’s local date. Select a task’s date to preview a new date, confirm the change or undo your last edit.

In task details, add, remove or reorder up to 20 items, preview the changes and undo the last edit. If a save is unconfirmed, retry the unchanged draft on the same page without creating a duplicate.

**Deleted a task by mistake?** Open Trash in the sidebar. Only members with accounts who belonged to the family at deletion and stayed in it can view and restore that task for 30 days. Restoring makes it visible to everyone currently in the family, including new members.

</details>

Run `bun run dev:desktop` to start the [Electron app](apps/desktop/README.md). It shares pages with Web and connects to the local backend independently. [Shared architecture roadmap (Chinese)](docs/engineering/shared-architecture-plan.zh-CN.md)

Run `bun run dev:mobile` to try the offline schedule sample, with language and theme controls. It does not connect to an account.

Run `bun run test:desktop` with the test database for the shared Web scenarios in hidden Electron windows.

## Product vision

Family finances, shared goals and habit tracking are planned features.

<details>
<summary>Planning a family trip to Yunnan, from saving up to staying active</summary>

**The following examples describe planned features. They aren’t available yet.** Imagine you’ve got eight months to plan a summer trip to Yunnan with your parents. Where do you start?

### Find a week that works for everyone

Your parents would rather travel on a weekday. You and your partner each have dates when you can’t take time off. Share the days you’re free and let the family calendar find a week that works. Nobody needs to know why Wednesday afternoon is blocked.

Once you’ve picked dates, make the trip a shared goal. This week you’ll ask your parents what they’d like to see, while your partner checks train fares. On Sunday, review what’s settled and what still needs a decision.

### Know how much you still need to save

Your family sets a **¥20,000** budget. By the end of the first month, you’ve put **¥5,300** toward the trip, including a **¥800** hotel deposit. Here’s how the family ledger would break it down, in Chinese yuan.

| Available to spend | Still to save | Monthly target for 7 months |
| -----------------: | ------------: | --------------------------: |
|             ¥4,500 |       ¥14,700 |                      ¥2,100 |

The deposit already counts toward the trip. If you’d prefer to save ¥2,000 a month, you’ll be ¥700 short. That gives you time to compare hotels or trim another expense together.

### Take a walk together, keep your own habits

You want to walk three times a week to get ready for a mountain trail. Confirm Sunday’s riverside walk once and it counts as both a family outing and one of your three walks. Anyone can join you without seeing the rest of your habit history.

### Ask AI for a new plan when the week changes

> I’m away Wednesday through Friday. Who could cover Friday pickup? Can I still fit in three walks?

We want DayWeave to flag the pickup that needs cover and suggest someone based on the availability your family has shared. With walks already planned for Monday and Sunday, you’d have two options for the third.

- **Keep the goal.** Take a 20-minute walk over lunch on Tuesday and keep the evening free for dinner together.
- **Ease up for a week.** Aim for two walks this week and return to three next week.

Review the changes and choose which ones to confirm. In this scenario, a family member could accept pickup on their phone while you review the week on your computer.

</details>

Read the [full product vision](docs/product/product-overview.zh-CN.md) and [roadmap](docs/product/development-plan.zh-CN.md) in Chinese.

## Architecture

Web and Electron share the same screens. The mobile app demonstrates an offline agenda with shared primitives and logic. It does not sign in to a live account.

- **[workspace](packages/workspace)** — Screens, interactions and session state
- **[ui](packages/ui) + [design-tokens](packages/design-tokens)** — Platform controls and theme colors
- **[core](packages/core) + [i18n](packages/i18n)** — Calendar dates, overlap rules, translations and date formatting
- **[contracts](packages/contracts) + [api-client](packages/api-client)** — Request and response schemas, client requests and response validation
- **[server](apps/server)** — Authorization, writes and database transactions

For example, change [calendarView.ts](packages/workspace/src/features/families/components/task/Desk/Calendar/calendarView.ts) in workspace to group the family calendar by member differently. Change overlap rules in core and cover them with unit tests.

[Local setup and tests](docs/development.md)
