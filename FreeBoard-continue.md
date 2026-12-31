# FreeBoard: continue from here

I'm a 1st-year B.Tech CSE student. FreeBoard is my website that shows which of my friends are free right now, plus everyone's timetables. This file summarises my earlier chat with Claude, up to 31 December 2026.

## Project
- Live site: https://freeboard.website/ (Vercel address: https://freeboard-phi.vercel.app/)
- Backend: https://free-board-ashen.vercel.app/
- GitHub: https://github.com/johanderick562008/FreeBoard
- On my laptop: D:\Projects\Free_Board\FreeBoard (main) and D:\Projects\Free_Board\freeboard-admin (admin, a separate project)
- Frontend: plain HTML, CSS and JS in `frontend/`. Backend: Python (FastAPI) in `backend/`. Both are on Vercel.

## How I like to work
- Show me a picture of the design first. Build it after I say "proceed".
- Give me a zip of only the changed files, with commands to extract, commit and push, and say which folder it is for.
- Use simple words. Test before giving it to me.
- When a feature changes, also update About, What's new, the pointers (spotlight.js), the JD assistant (ask.js) and the README if needed.

## Already on GitHub (last checked commit: 3a4e579)
- Install app button, install icon on top and install reminders
- "Christmas theme has ended" popup, from 8 January 2027
- Friend request notifications. A real one reached my phone.
- "When friends are free" notifications for chosen friends, and pinned friends
- The free-time notifications need a cron-job.org timer that opens https://free-board-ashen.vercel.app/alerts/tick with the schedule `* 8-18 * * 1-5`, time zone Asia/Kolkata. Ask me if I have set it up.

## Decided
- Keep the limit of one request notification per hour from the same person. Do not use freeboard-notification-repeat-fix.zip.

## Not finished
1. **Undo the pasted zip.** I extracted freeboard-card-menu.zip (three-dot menu) into the main folder and want to undo it. It was not on GitHub when last checked. It changed 8 files (app.html, friends-free.css, styles.css, app.js, ask.js, pins.js, spotlight.js, whatsnew.js) and added 2 (css/card-menu.css, js/card-menu.js). First ask me to run `git status` and show you the result, because undoing also removes other uncommitted edits in those files.
2. **Three-dot menu.** I asked for one three-dot button on each friend card with Pin, Edit and Delete. A fixed version is ready: freeboard-three-dot-menu-update.zip (11 files). It fixes the phone Back button and the see-through menu on the Aurora theme. Ask me if I still want it.
3. **FreeBoard name design.** I want a permanent, unique name at the top left that doesn't change with each person's font. Design 13 was picked: the Righteous font with a small clock as the "o". Show me the picture on the real top bar first.
