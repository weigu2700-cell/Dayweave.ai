![DayWeave.ai](docs/assets/dayweave.png)

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a>
</p>

<h1 align="center">Your own routines, your family’s plans</h1>

<p align="center">
  Plan the day, share errands and turn a note into a checklist with your family.<br>
  <strong>Local desktop demo · No account needed · Simulated AI</strong>
</p>

<p align="center">
  <a href="#try-dayweave">Demo</a> · <a href="#the-family-dashboard">Features</a> · <a href="#product-vision">Vision</a> · <a href="docs/development.md">Docs</a>
</p>

![Family dashboard with task cards, assignees, checklists, a daily summary, a calendar and a shared note](docs/assets/family-desk.en.png)

_English web preview with sample data. The scheduling conflict is an example built into the demo._

## The family dashboard

School pickup is at 4:30, dinner still needs a few ingredients and there’s a package by the door. A glance at Today tells you that Lin is handling pickup and Chen is getting groceries. Nobody’s claimed the package, so you take it on your way home.

- **Plan ahead.** Check today’s progress or look at the next seven days.
- **Share the work.** Select a family member to see their tasks and hand off an errand.
- **Shop together.** Check off groceries one by one as they go into the basket.
- **Keep a family note.** Turn ideas into a task draft without losing the original note.

<p align="center">
  <img src="docs/assets/shopping.en.png" width="350" alt="Dinner shopping with Chen. One of four items is in the basket.">
</p>

## From a sentence to a task

> Buy milk and bread tomorrow

In this simulated draft, DayWeave has turned “tomorrow” into a date and picked the shopping category. You can still choose a time or give milk and bread their own checkboxes.

![Task draft with a date and shopping category filled in, plus controls to add items, discard the draft or confirm](docs/assets/task-draft.en.png)

**The task only appears on the family dashboard when you confirm.** For an existing task, you can also preview a new time or a different person before saving the change.

**Personal space** is available after signing in locally, even without a family. Plans are private by default. Add a title and optional date and time, check off a plan or reopen it. Choose one family member at a time and preview what they will see. Share just a busy time or selected details. Updates sync automatically. Stop sharing at any time. Edit a title or schedule, clear the date and time, or move a plan to Trash. Only you can restore it for 30 days. Restoring keeps its completion status. The personal workspace opens on Today. Reschedule plans, mark them done or undo the latest quick action.

**Personal goals** are private. In the Web workspace, enter a name, estimated duration and optional deadline. Track total minutes, correct earlier entries or log time beyond the estimate.

**Who can see my tasks?** Everyone in the family can read saved family tasks and the shared note, regardless of the assignee. The signed-in dashboard checks for updates every 30 seconds while visible and when you return. Offline data may be stale. The dashboard clears family content when it detects that access has ended.

**Deleted a task by mistake?** Open Trash in the sidebar. Only members with accounts who belonged to the family at deletion and stayed in it can view and restore that task for 30 days. Restoring makes it visible to everyone currently in the family, including new members.

**Overdue** groups unfinished tasks dated before today by category, using your device’s local date. Select a task’s date to preview a new date, confirm the change or undo your last edit.

For a dated family task, preview 2–12 weekly occurrences before adding them. Each has its own checklist. Editing, completing or removing one leaves the rest unchanged.

Choose **Rotate assignees** to take turns in the order you select. If someone leaves, their tasks become unassigned and everyone else keeps their turns.

In a weekly task, change or clear the time for this and following occurrences or the entire series. Review each date before saving. Edited occurrences start unchecked. You can undo the last edit on this page. Before saving, each selected occurrence shows the assignee’s other unfinished tasks at the new time. You can still save.

In task details, add, remove or reorder up to 20 items, preview the changes and undo the last edit. If a save is unconfirmed, retry the unchanged draft on the same page without creating a duplicate. Apply migrations through 0022, update Web and Server together and reload open tabs.

Direct assignment takes effect immediately. For a handoff, the current assignee remains responsible until the recipient accepts that occurrence. The family desk flags unfinished tasks assigned to the same person at the same date and minute. You can check other commitments before requesting or accepting a handoff. When creating a task, check other unfinished tasks assigned to the same person at the same minute. Weekly previews follow the rotation order. You can still save.

In Family polls, propose 2–6 dates, vote for one and change your vote until the creator or family owner closes the poll. Members see totals and their own choice. After voting closes, the creator or family owner can turn a winning date into one shared outing. Choose among tied dates before confirming.

<details>
<summary>What does the AI see? Can I use DayWeave without it?</summary>

You can add, edit and check off tasks by hand. AI drafts require a separately configured local model. For a new draft, the model receives the text you submit, the local date and instructions for creating the draft. DayWeave doesn’t attach your family name, member list or other tasks. The screenshot uses a simulated response.

</details>

## Try DayWeave

**Choose your language.** The web app follows your browser. Use the language menu to switch to English or Simplified Chinese. The demo and the regular app remember your choice separately in this browser. Family notes and tasks stay in their original language. For real AI drafts, use Chinese for now.

**Try the demo without an account.** After [installing dependencies](docs/development.md#run-locally), run `bun run demo` from the repository root and open [the local demo](http://127.0.0.1:4317/). It uses sample data and simulated AI. Refresh to reset. Stop it with Ctrl+C before starting the regular web app.

**The web app is currently a local preview for desktop browsers.** Sign-in codes go to a test inbox on your computer. The mobile app has a welcome screen only.

1. Follow the [local setup guide](docs/development.md#run-locally) and sign in with a test email address.
2. Create a family and choose the name your family calls you. Start on your own or share an invitation code.
3. Add “Weekend picnic” and list the blanket, sandwiches and kite. Check off what’s already packed and hand the remaining prep to someone else.

Run `bun run dev:desktop` for the standalone [Electron preview](apps/desktop/README.md). The desktop shell does not yet connect to family data.

## Product vision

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

Read the [full product vision](docs/product/product-overview.zh-CN.md) and [roadmap](docs/product/development-plan.zh-CN.md) in Chinese.
