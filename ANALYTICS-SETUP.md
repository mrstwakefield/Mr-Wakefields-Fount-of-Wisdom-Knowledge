# Anonymous usage stats → Google Sheet

The revision site sends **anonymous totals** to a Google Sheet you own. It works the same way as the GCSE site.

| Sent | Never sent |
|---|---|
| Games started, and right/wrong per game | Names, emails or the report-box name |
| Right/wrong per card (card number, topic, question, AO) | Device codes or any ID |
| Which wrong option was picked on a card's multiple-choice question (the option's text, added up across everyone) | Anything typed |
| The date and year group (12 / 13) | |
| Minutes on the site, and which hour of the day it was used | Which student did what |
| Feature use, e.g. "Theme picked: Galaxy Brain", "Tab opened: Arcade", "Level reached: Level 12" | |
| "First time this device has sent anything" / "first time today" (used to count students) | Anything from teacher mode or demo mode |

Students can switch it off in **Saves → 📊 Anonymous usage stats**.

## The tabs

- **Summary**: headline numbers, then a chart with its table for each of: daily use (last 30 days), activity by hour, topics, AOs, most played games, % right by game, what gets used, themes and pets in use, the hardest cards, the most-picked wrong answers and the easiest cards. Redrawn every 10 minutes, or straight away from **Fount stats → Refresh summary**.
- **Daily**: one row per date and year group.
- **Games**: how often each game is started.
- **Modes**: right/wrong per game.
- **Cards**: right/wrong per card.
- **Events**: how often each feature is used (tabs, themes, pets, games finished, levels reached, focus sessions, mock papers, card reports, moving progress). It also has "Theme in use" and "Pet in use": each device adds 1 the first time it opens the site each day, so these count student-days, defaults included.
- **Hours**: activity by hour of the day.
- **Wrong picks**: how often each wrong option is picked on each card's multiple-choice question.
- **Topic weeks**: answers and % right for each topic, per week and year group (totals only).

The Summary also shows minutes on the site in the last 7 days, average minutes per student-day and the busiest hour.

## Updating the script (keeps the same web address)

1. Open the sheet → **Extensions → Apps Script**.
2. Select everything in the editor, delete it, and paste in the whole of `analytics-script.gs`. Click **Save**.
3. Choose **setup** in the function menu and click **Run**.
4. **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy.**

## Clearing the data

Run **wipeData** from the Apps Script editor. It keeps the tabs and headings.

## First-time setup

1. Create a Google Sheet, then **Extensions → Apps Script**. Paste in `analytics-script.gs` and save.
2. Run **setup** and approve the permissions.
3. **Deploy → New deployment → Web app**. Execute as **Me**, Who has access **Anyone**. Deploy and copy the URL (ends in `/exec`).
4. Put the URL in `ANALYTICS_URL` in `index.html`.

"Anyone" only means the site can send numbers without students logging in. Nobody can read the sheet unless you share it.

## Topic of the week and the class topic chart (added December 2026)

The script now does two more things. To switch them on, paste the latest `analytics-script.gs` into Apps Script, save, then **Deploy → Manage deployments → ✏️ Edit → Version: "New version" → Deploy**, and run `setup` once.

- **Topic of the week.** A new **Settings** tab appears in the sheet. Type a topic next to `y12` and/or `y13` (for example `Memory` or `Research methods`, as the site names them). Within a few hours, students in that year see it on their plan, and their "10 cards" task and Start button point at it. Clear the cell to turn it off.
- **Every student, every topic.** The teacher page (`teacher.html`) shows right-answer rates per topic across all students, weakest first. It uses the anonymous card totals already in the **Cards** tab: no names.
- **Most-picked wrong answers** (added December 2026). The teacher page shows the wrong options students choose most often, with the right answer beside each, filterable by topic, plus a "Copy as a starter" button. The Summary tab lists the top 15 too. These come from the new **Wrong picks** tab: option text and totals only, no names. Until the script is redeployed (New version), the box says it is waiting.
- **Trends** (added December 2026). The teacher page charts the last 12 weeks for each year group (questions answered, student-days active and % right) and shows a heatmap of % right by topic, week by week, so you can see which topics stay weak. It reads the **Daily** tab and the new **Topic weeks** tab (totals only, no names). Topic weeks only starts filling once the script is redeployed (New version). Until then, the box says it is waiting.
- **Year 12 vs Year 13** (added December 2026). Projector mode → ⚔️ Year 12 vs Year 13 shows this week's total right answers for each year group, side by side. It uses the same anonymous daily totals. Until you redeploy, it shows questions answered instead of right answers.
- **Class spec map.** The teacher page also lists every AQA spec point with the share of its questions the class has tried and how often they get them right, plus the six least practised points. It reads the same anonymous **Cards** tab. Until the script is redeployed (New version), the box says it is waiting.
