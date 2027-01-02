// About FreeBoard — the ⓘ button at the right end of the tab bar (visible on all four tabs).
// Two tabs inside:
//   • "How to use FreeBoard" — the user guide, one short section per feature, each with a
//     small picture drawn with the app's own styles (made-up Marvel names, never real users).
//   • "What's new" — the latest updates.
// To announce a future update: add an entry at the TOP of UPDATES and change UPDATES_VERSION,
// so everyone sees the little dot on ⓘ again until they open "What's new".
(function(){
  const UPDATES_VERSION = '2027-01-sections';
  const SEEN_KEY = 'freeboard-seen-updates';

  // ------------------------------------------------------------ What's new ---
  const UPDATES = [
    {
      tag: 'New', title: 'SASTRA first years: choose your section',
      intro: 'All the first-year sections are already in FreeBoard. Choose yours and your whole week fills in.',
      points: [
        ['Where', 'Open <b>Timetable</b> and tap <b>SASTRA first year ▾</b>.'],
        ['Look first', 'See the section’s week, day by day, before you use it. Period times come along.'],
        ['Already have a timetable?', 'Using a section replaces it. You can also fill only your empty periods.'],
        ['DSC and lab batches', 'These can differ. Tap the pencil and change those periods after.'],
        ['Another college or year?', 'Tap <b>Hide this</b> in the list. Quick setup and the other ways are still there.'],
      ],
    },
    {
      tag: 'New', title: 'Games with friends',
      intro: 'Free period and nothing to do? Challenge a friend to a quick game, right here.',
      points: [
        ['Where', 'Tap the round game button above JD on <b>Live</b>, or open <b>You → Games</b>. You can also tap <b>⋮</b> on a friend in People and choose <b>Challenge</b>.'],
        ['The games', 'Tic Tac Toe, Hand Cricket (0 to 10) and Rock Paper Scissors. Secret picks stay hidden until you’ve both picked.'],
        ['Imposter', 'For 3 to 14 friends in the same place. Make a room, and each phone gets its own secret card. One of you doesn’t know the word.'],
        ['Mafia', 'For 6 to 14 friends in the same place, and a narrator. Each phone shows its own secret character, and the rules are in the app.'],
        ['Nobody free?', '<b>JD-bot</b> is at the top of every game with a friend. In Tic Tac Toe, choose Easy, Medium or Hard.'],
        ['You decide', 'Tap the settings icon in Games to choose who can challenge you, or turn challenges off. Only the two players see a game.'],
      ],
    },
    {
      tag: 'New', title: 'Report a problem, and get a reply',
      intro: 'Something not working? Tell me from inside FreeBoard, and see the answer there too.',
      points: [
        ['Where', 'Open <b>You</b> and tap <b>Report a problem</b>. Pick what it’s about and describe what happened.'],
        ['The reply', 'It shows in the same place, and as a notification if you switched those on. You also see when it’s fixed.'],
        ['What’s sent', 'Your message, your name, phone type, app version, the page you were on and your last error code.'],
        ['Announcements', 'Important news now shows at the top of <b>Live</b>. Tap <b>✕</b> and it doesn’t come back.'],
      ],
    },
    {
      tag: 'New', title: 'People you may know',
      intro: 'Find classmates faster. <b>People</b> now suggests students who share friends with you.',
      points: [
        ['Who shows up', 'Students who have some of your friends on their board, most mutual friends first. Swipe the row, or tap <b>See all</b>.'],
        ['Add', 'Sends a normal request. They still have to accept it.'],
        ['Not interested', 'Tap <b>✕</b> and that person won’t be suggested to you again. They aren’t told.'],
        ['Don’t want to be suggested?', 'Switch off <b>Show me in mutual friends</b> in <b>You → Timetable privacy</b>.'],
      ],
    },
    {
      tag: 'New', title: 'Mutual friends, and Add back',
      intro: 'See who you both know before you add or accept someone, and add them back in one tap.',
      points: [
        ['Mutual friends', 'They show under a name in search, in friend requests and on a friend’s page. Tap the line to see who they are. You only see people already on your board.'],
        ['Add back', 'After you accept a request, tap <b>Add back</b> to ask to see their timetable too. Tap <b>Requested</b> to unsend it.'],
        ['Your choice', 'Don’t want to appear in other people’s mutual friends? Switch off <b>Show me in mutual friends</b> in <b>You → Timetable privacy</b>.'],
      ],
    },
    {
      tag: 'New', title: 'About the developer',
      intro: 'See who made FreeBoard, and open his portfolio, LinkedIn and GitHub.',
      points: [
        ['Where', 'Open <b>You</b> and tap <b>About the developer</b>, near the bottom.'],
      ],
    },
    {
      tag: 'New', title: 'A new FreeBoard name',
      intro: 'The name at the top has its own design now, with a small clock as the “o”.',
      points: [
        ['Same for everyone', 'It keeps its shape whichever font you pick in <b>Appearance</b>. Its colours follow your theme.'],
      ],
    },
    {
      tag: 'New', title: 'Cleaner cards in People',
      intro: 'The three icons on each friend’s card are now one <b>⋮</b> button.',
      points: [
        ['Three dots', 'Tap <b>⋮</b> at the top right of a card for <b>Pin</b>, <b>Edit</b> and <b>Delete</b>. They work the same as before.'],
        ['Who’s pinned', 'Pinned friends have a small pin beside their name.'],
      ],
    },
    {
      tag: 'New', title: 'Know when friends are free, and pin friends',
      intro: 'Choose the friends you care about most, and FreeBoard tells you when they’re free.',
      points: [
        ['Choose friends', 'Tap the <b>bell</b>, then <b>Choose</b> next to <b>When friends are free</b>. They aren’t told.'],
        ['When it comes', 'As their free time starts, or as soon as they mark a class as cancelled. Friends free at the same time share one notification.'],
        ['Only when I’m free too', 'On by default, so it doesn’t disturb you in class. There’s also <b>Pause for today</b> for holidays.'],
        ['Pin friends', 'In <b>People</b>, tap <b>⋮</b> on a card, then <b>Pin</b>. Pinned friends come first in every list. Only you can see your pins.'],
      ],
    },
    {
      tag: 'New', title: 'Notifications for friend requests',
      intro: 'Know as soon as someone wants to add you, even when FreeBoard is closed.',
      points: [
        ['Switch it on', 'Install FreeBoard and open it from its icon. Then tap the <b>bell</b> and switch on <b>Notify me</b>.'],
        ['Tap to answer', 'The notification opens FreeBoard with the request ready to accept or decline.'],
        ['Each device', 'Your phone and laptop have their own switch. Logging out stops them until you sign in again. Tap <b>Send a test</b> to check they arrive.'],
        ['iPhone', 'Add FreeBoard to your Home Screen first, then open it from there and switch it on.'],
      ],
    },
    {
      tag: 'New', title: 'Your timetable has its own tab',
      intro: 'Everything about your timetable moved from People to the new <b>Timetable</b> tab. Nothing is lost, it’s just in one place.',
      points: [
        ['Today first', 'It always opens on today. Swipe the card left or right for other days, or tap the dots below it.'],
        ['Right now', 'The period going on now has an outline and shows how many minutes are left.'],
        ['Edit', 'Tap the <b>pencil</b>, tap your periods, then tap a subject. Tap <b>Done</b> to go back.'],
        ['All options', 'Below the card: Quick setup, copy a friend’s, share with your class, use a class link, period times, who can see your subjects, and clear.'],
        ['People', 'Now shows only your friends. Tap one to see their week.'],
      ],
    },
    {
      tag: 'New', title: 'Meet JD, FreeBoard’s chatbot',
      intro: 'A round button above the tabs. Tap it and ask JD in your own words.',
      points: [
        ['Who’s free', 'Try “Who’s free after lunch?” or “Is Thor free at 2?”. Tap a ready-made question or type your own.'],
        ['Plan together', 'Ask “When are Groot and I both free?”. It shows every period you share, and a message you can send.'],
        ['Class cancelled', 'Type “My 11 o’clock class got cancelled”. It shows you as free only after you tap <b>Yes, I’m free</b>.'],
        ['Typos are fine', '“who is fre tmorrow” works too. JD shows what it understood, and asks if it isn’t sure.'],
        ['Private', 'JD only knows what you can already see in FreeBoard. Your questions aren’t saved.'],
      ],
    },
    {
      tag: 'New', title: 'Five new special editions: Eclipse, Aurora, Nebula, Premiere and Christmas',
      intro: 'Like Doomsday, each one has its own background, launch screen and tap effect.',
      points: [
        ['Eclipse', 'A black sun with a burning corona. The moon slides over the sun when FreeBoard opens, and every tap sparks a little eclipse.'],
        ['Aurora', 'Northern lights over the mountains. The F draws itself in rainbow light, and taps send out a ring of stars.'],
        ['Nebula', 'A purple galaxy with a ringed planet. A moon orbits the F at launch, and taps leave an orbit and stardust.'],
        ['Premiere', 'Black and red, like opening night. A red F slams in at launch, your free friends on Live show as posters, and taps leave a red ring.'],
        ['Christmas', 'Snow, twinkling serial lights and Santa hats on your free friends. Santa flies past when you open FreeBoard, and taps burst into snowflakes. It is on for everyone until 7 January. After that, FreeBoard asks you to choose your next theme. Change it any time from the theme icon.'],
        ['Try them', 'Go to You → <b>Appearance</b> and pick one under Special edition. Your other themes stay as they were.'],
        ['Best time to meet', 'On <b>Together</b>, the week grid now rings your best free period and lists it on top. Tap it to see who’s free.'],
        ['Calmer swiping', 'On phones, swiping between tabs is now off unless you turn it on in You → <b>Gestures</b>. It only switches after a proper swipe, not a small slip.'],
        ['Class links set everything', 'A class link from your class now sets your periods, timings and number of slots in one go.'],
      ],
    },
    {
      tag: 'New', title: 'Fill your timetable by tapping, not typing',
      intro: 'Type your subjects once. Then tap periods and pick a subject.',
      points: [
        ['Your subjects', '<b>Timetable</b> → <b>pencil</b> → <b>✎ Edit</b>. Add each subject once and tap <b>OK</b>.'],
        ['Tap periods, then a subject', 'Tap every Physics period, then tap <b>Physics</b>. They all fill and save at once. <b>Select all</b> and <b>Clear selection</b> are right below.'],
        ['Free is always there', 'Tap your free periods, then tap <b>Free</b>.'],
      ],
    },
    {
      tag: 'New', title: 'Extra class? Show you’re busy today',
      intro: 'The opposite of “Free today”: for when a free period suddenly gets a class.',
      points: [
        ['I’m busy', 'On <b>Live</b>, during a free period, tap <b>I’m busy</b>. Or tap <b>Extra class</b> next to “Later today”.'],
        ['Name it if you like', 'Type the class, like “Physics extra class”. Friends see it, or just “Busy” if they can’t see your subjects.'],
        ['Today only', 'Your saved timetable doesn’t change. Everything goes back to normal tomorrow, or tap <b>Undo all</b>.'],
      ],
    },
    {
      tag: 'New', title: 'Share your class timetable with a link',
      intro: 'New semester? One person sets it up, the whole class copies it.',
      points: [
        ['Share as link', '<b>Timetable</b> → <b>Share with your class</b>. Name it, like “Section E · Semester 2”, and send it to your class group.'],
        ['Use a class link', 'Open the link and tap <b>Copy into my timetable</b>, or only fill your empty periods. No account yet? Sign in and it’s waiting for you.'],
        ['Tidier My timetable', 'Quick setup, Copy a friend’s and Share now sit in three big buttons. Privacy is one tap below.'],
        ['Send a suggestion', '<b>You → Send a suggestion</b>: ideas go straight to the developer.'],
        ['Install in one tap', '<b>You → Install app</b> or the <b>download icon</b> at the top installs FreeBoard straight away in Chrome and Edge. The icon goes away once it’s installed. On iPhone, You → Install app shows the steps.'],
      ],
    },
    {
      tag: 'New', title: 'Class cancelled? Show you’re free',
      intro: 'Plus control over who sees your subjects.',
      points: [
        ['Free today', 'On <b>Live</b>, tap <b>I’m free</b> when a class is cancelled. Friends see “Free today · class cancelled”. Your timetable doesn’t change, and it resets at midnight.'],
        ['Timetable privacy', '<b>You → Timetable privacy</b>: show subjects to everyone, close friends only, or nobody. Others then see just “Busy”. Your free periods always show.'],
        ['Smoother', 'Grey shapes while things load, and clear next steps when your circle is empty.'],
      ],
    },
    {
      tag: 'New', title: 'Set up your timetable in a minute',
      intro: 'Tap only your free periods. FreeBoard fills in the rest as Class.',
      points: [
        ['Quick setup', '<b>Timetable</b> → <b>Quick setup</b>. Tap the free periods, tap Done, then “Mark the rest as Class”.'],
      ],
    },
    {
      tag: 'New', title: 'Swipe, double-tap and peek',
      intro: 'FreeBoard now works with the gestures you already know from Instagram.',
      points: [
        ['Swipe', 'On your phone, swipe left or right to move between <b>Live, Browse, Together, Timetable, People</b> and <b>You</b>. Turn it on in <b>You → Gestures</b>.'],
        ['Double-tap', 'Tap a friend’s note twice quickly to send ❤️. Double-tap again to take it back.'],
        ['Peek', 'Press and hold a friend’s circle on Live to see their whole day. Let go to close, or slide up to open their timetable.'],
        ['Always there', 'Everyone on your board now stays in the circles row. The coloured ring means they’re free right now.'],
        ['Live updates', 'New notes, timetable changes, names and avatars appear by themselves within seconds. No need to refresh.'],
      ],
    },
    {
      tag: 'New', title: 'Notes',
      intro: 'Leave a short note above your avatar on Live, like “Library till 4”. It disappears at midnight.',
      points: [
        ['How', 'On <b>Live</b>, tap <b>Your note</b> at the start of the circles row and write up to 60 characters.'],
        ['Who sees it', 'Everyone who can see your timetable, your <b>Close friends</b>, or people you pick for that note.'],
        ['Private', 'Your Close friends list is secret. A note looks the same to everyone who gets it, and people you didn’t pick see nothing.'],
        ['React', 'Tap a friend’s note to react 👍 ❤️ 😂 😮 😢 🔥. Only they see it. Tap your own note to see who saw it and who reacted.'],
      ],
    },
    {
      tag: 'New', title: 'A new look, and avatars',
      intro: 'FreeBoard now works like the apps you use every day. Everything you had is still here.',
      points: [
        ['Tabs', 'On phones the sections are at the bottom: <b>Live, Browse, Together, Timetable, People</b> and <b>You</b>. On a laptop they’re in a menu on the left.'],
        ['🔔 Requests', 'Friend requests have their own bell at the top, with a count when someone’s waiting.'],
        ['You', 'Your profile: avatar, board counts, your timetable, period times, appearance, the guide and log out.'],
        ['Avatars', 'Tap <b>Edit profile</b> to pick a cute animal or a sticker instead of your initials.'],
        ['Prefer the old look?', 'Open <b>Appearance</b> and choose <b>Layout → Classic</b>.'],
      ],
    },
    {
      tag: 'New', title: 'Copy a classmate’s timetable',
      intro: 'Same section, same timetable. Copy a friend’s instead of filling every cell.',
      points: [
        ['How', 'Open <b>Timetable</b>, then tap <b>Copy a friend’s timetable</b>. Pick a friend, check the preview, and confirm.'],
        ['After', 'Their classes and period times become yours. Change any cell like before. They aren’t told.'],
      ],
    },
    {
      tag: 'New', title: 'Free Together: whole week at a glance',
      intro: 'Under the usual list of times when everyone is free, there’s now a grid of the whole week.',
      points: [
        ['Numbers', 'Each box shows how many of the people you picked are free in that period. Brighter means more.'],
        ['Tap a box', 'See exactly who’s free and who’s in class, and which class.'],
      ],
    },
    {
      tag: 'New', title: 'Board counts',
      intro: 'Under your name you’ll now see two counts. Tap either one to see the list. <b>Only you can see these lists</b>, nobody else.',
      points: [
        ['On my board', 'People whose timetable you can see. Remove anyone from here.'],
        ['Can see mine', 'People who can see your timetable. Tap <b>Add back</b> to see theirs too, or <b>Remove</b> to stop them seeing yours. They aren’t told.'],
      ],
    },
    {
      tag: 'New', title: 'Appearance — themes, fonts and the Doomsday Edition',
      intro: 'Make FreeBoard look the way you like. Tap the <b>palette</b> button next to <b>⚙</b> at the top. Your look is only on your device, so your friends keep theirs.',
      points: [
        ['Doomsday', 'A special edition with drifting smoke, forged-iron cards, The Warden watching from the background, its own launch screen, and a spark effect every time you tap.'],
        ['Themes', 'Classic Green, Midnight, Daylight, Sakura Night and Terminal.'],
        ['Custom', 'Pick your own background and highlight colours.'],
        ['Font & size', 'Choose Grotesk, Rounded, Serif or Mono, and make text smaller or larger.'],
      ],
    },
    {
      tag: 'New', title: 'Groups — your own shortcuts',
      intro: 'Make groups like Hostellers, Class or Cricket team and see just those people. Only you can see your groups.',
      points: [
        ['Create', 'In <b>People</b>, tap <b>+ New group</b>, give it a name and tick people from your board. You can add yourself too.'],
        ['Live Now', 'Tap a group to see who in that group is free right now, and who is in class.'],
        ['Browse', 'Pick a day, a period and a group to see who in that group is free then.'],
        ['People', 'Tap a group to show only its people.'],
        ['Free Together', 'Tap a group to tick all its members at once and see when the whole group is free together.'],
        ['Edit', 'Tap <b>✎</b> next to a group to rename it, add or remove people, or delete it. Deleting a group never removes anyone from your board.'],
      ],
    },
    {
      tag: 'New', title: 'Meet the developer',
      intro: 'Hover over (or tap) <b>Developed by @Johan_Derick</b> at the bottom-left corner to open the portfolio, GitHub and LinkedIn profiles.',
      points: [],
    },
  ];

  // ----------------------------------------------------------------- Guide ---
  // Each picture is a tiny, non-clickable copy of the real screen.
  const shot = (html) => `<div class="ab-shot" aria-hidden="true">${html}</div>`;
  const GUIDE = [
    {
      id: 'start', icon: '👋', title: 'Getting started',
      text: 'FreeBoard shows which of your friends are free right now — and when you’re all free together.',
      steps: [
        'Sign in with <b>Continue with Google</b>. No password needed.',
        'The first time, pick a <b>username</b> (letters, numbers and _). Friends find you by it.',
        'Set your timetable and add your friends — the next sections show how.',
      ],
    },
    {
      id: 'timings', icon: '⚙', title: 'Match your college timings',
      text: 'Every college has a different bell schedule. Set yours once so every period shows the right time.',
      steps: [
        'Open <b>Timetable</b> and tap <b>Period times</b>.',
        'Change any start or end time. Use <b>+ Add period</b> or <b>− Remove last period</b> if your day is longer or shorter (1–16 periods).',
        'Tap <b>Save</b>. <b>Reset to default</b> brings back the standard 8 periods.',
        'Your times are only for you — a friend at another college keeps theirs.',
      ],
      pic: shot(`
        <div class="ab-title">Period times</div>
        ${[['1','08:45','09:45'],['2','09:45','10:45'],['3','11:00','12:00']].map(([n,a,b]) =>
          `<div class="ab-row"><span class="ab-mono">Period ${n}</span><span class="ab-input">${a}</span><span>–</span><span class="ab-input">${b}</span></div>`).join('')}
        <div class="ab-btns"><span class="btn ghost">+ Add period</span><span class="btn primary">Save</span></div>`),
    },
    {
      id: 'timetable', icon: '📅', title: 'Set your timetable',
      text: 'Your timetable tells FreeBoard when you’re free. Fill it once a semester.',
      steps: [
        'Open <b>Timetable</b> and tap the <b>pencil</b>.',
        'Under <b>Your subjects</b>, tap <b>✎ Edit</b>, type each subject once and tap <b>OK</b>.',
        'Tap every period of one subject (tap again to un-select), then tap that subject, like <b>Physics</b>. They all fill and save at once.',
        'Tap your free periods, lunch or anything you skip, then tap <b>Free</b>. Empty periods count as <i>in class</i>, so mark your free ones.',
        '<b>Select all</b> picks every period, <b>Clear selection</b> un-picks them. Every change saves by itself. Tap <b>Done</b> to go back to your cards.',
        'SASTRA first year? <b>Choose your section</b> fills the whole week at once.',
        'Other ways: the options below the card. <b>Quick setup</b> (tap only free periods), <b>Copy a friend’s timetable</b>, or <b>Use a class link</b> someone shared.',
      ],
      pic: shot(`
        <table class="tt ab-tt">
          <tr><th>Day</th><th>08:45</th><th>09:45</th><th>11:00</th></tr>
          <tr><td class="day">Monday</td><td class="cell busy">Physics</td><td class="cell free">Free</td><td class="cell busy sel-cell">Maths</td></tr>
          <tr><td class="day">Tuesday</td><td class="cell busy">C Lab</td><td class="cell busy">C Lab</td><td class="cell busy sel-cell">Maths</td></tr>
        </table>
        <div class="ab-btns"><span class="sp-chip" style="--c:#7fb3ff"><i></i>Physics</span><span class="sp-chip on" style="--c:#c59bff"><i></i>Maths</span><span class="sp-chip fr" style="--c:var(--free)"><i></i>Free</span></div>`),
    },
    {
      id: 'mytimetable', icon: '🗒️', title: 'See your timetable',
      text: 'The <b>Timetable</b> tab shows your week, one card for each day.',
      steps: [
        'Tap <b>Timetable</b>. It always opens on today. On weekends it opens on Monday.',
        'Swipe the card left or right to see another day, or tap the dots below it. On a laptop you see all five days together.',
        'The outlined period is the one going on now, with the minutes left.',
        'Tap the <b>pencil</b> to edit. Scroll down for the rest: Quick setup, copy, share, class link, period times, who can see your subjects, and <b>Clear timetable</b>.',
      ],
      pic: shot(`
        <div class="ab-title">Wednesday <span class="ab-dim">Today</span></div>
        ${[['8:45','Physics'],['9:45','Maths'],['11:00','Free']].map(([t, n]) =>
          `<div class="ab-row"><span class="ab-mono">${t}</span><span${n === 'Free' ? ' style="color:var(--free)"' : ''}>${n}</span></div>`).join('')}`),
    },
    {
      id: 'friends', icon: '🤝', title: 'Add friends',
      text: 'You only see people who accepted your request — and they only see you after accepting.',
      steps: [
        'In <b>People</b>, search a name or username and tap <b>Send request</b>.',
        'The button turns into <b>Requested</b> while you wait. Changed your mind? Tap <b>Requested</b> → <b>Yes, unsend</b>.',
        'When they accept, it shows <b>✓ Accepted</b> and they appear on your board.',
        'Requests sent to you show under the <b>bell</b> at the top. Tap <b>Accept</b> or <b>Decline</b>.',
        'Want to hear about them when FreeBoard is closed? Install FreeBoard, open the bell there and switch on <b>Notify me</b>.',
      ],
      pic: shot(`
        <div class="ab-search">Search by username or name…</div>
        <div class="ab-result"><span>Tony Stark <span class="ab-dim">@ironman</span></span><span class="btn ghost req-state accepted">✓ Accepted</span></div>
        <div class="ab-result"><span>Wanda Maximoff <span class="ab-dim">@scarletwitch</span></span><span class="btn ghost req-state">Requested</span></div>
        <div class="ab-result"><span>Thor Odinson <span class="ab-dim">@godofthunder</span></span><span class="btn primary">Send request</span></div>`),
    },
    {
      id: 'live', icon: '🔴', title: 'Live Now',
      text: 'Opens by default. Shows who on your board is free in the period running right now.',
      steps: [
        '<b>Free right now</b> lists who is free; <b>In class right now</b> shows who is busy and with what.',
        'The badge tells you the moment: <b>CLASSES ON</b>, <b>BREAK</b> between periods, or <b>WEEKEND</b>.',
        'On a Saturday it asks if it’s a <b>holiday</b> or a <b>working day</b> — and which weekday’s timetable it follows.',
        'Want a notification when certain friends are free? Tap the <b>bell</b>, then <b>Choose</b> next to <b>When friends are free</b>.',
        'It updates by itself. Changes show within seconds, without refreshing.',
      ],
      pic: shot(`
        <div class="ab-bar"><span class="badge">Classes on</span><span class="ab-mono">Monday · <b>11:00 – 12:00</b></span><span class="ab-count">2 / 4 free</span></div>
        <div class="ab-cards">
          <div class="flip"><div class="name">Tony</div><div class="tag">Free now</div></div>
          <div class="flip"><div class="name">Natasha</div><div class="tag">Free now</div></div>
        </div>
        <div class="ab-lbl">In class right now</div>
        <div class="chip-row"><span class="chip">Bruce — Physics Lab</span><span class="chip">Peter — Maths</span></div>`),
    },
    {
      id: 'ask', icon: '💬', title: 'Ask JD',
      text: 'JD is FreeBoard’s chatbot. The round button above the tabs opens the chat, for questions about free periods and how FreeBoard works.',
      steps: [
        'Tap the button, then tap a question or type your own, like <b>Who’s free after lunch?</b>',
        'Ask about a friend: <b>Is Thor free at 2?</b> or <b>When are Groot and I both free?</b>',
        'JD shows you as free or busy only after you confirm.',
        'JD also explains the games, notifications and everything else here. Try <i>How do I play Mafia?</i> or <i>Notifications aren’t coming</i>.',
        'JD only knows what you can already see, and can’t answer other topics.',
      ],
    },
    {
      id: 'browse', icon: '🗓', title: 'Browse',
      text: 'Like Live Now, but for any day and period — great for planning ahead.',
      steps: [
        'Pick a <b>day</b>, then a <b>period</b>.',
        'See who is <b>✓ Free</b> and who is <b>✕ In class</b> at that time.',
      ],
      pic: shot(`
        <div class="ab-pills"><span class="pill">Mon</span><span class="pill sel">Tue</span><span class="pill">Wed</span><span class="pill">Thu</span><span class="pill">Fri</span></div>
        <div class="ab-pills"><span class="pill slot">08:45 – 09:45</span><span class="pill slot sel">09:45 – 10:45</span><span class="pill slot">11:00 – 12:00</span></div>
        <div class="chip-row"><span class="chip free">Steve</span><span class="chip free">Shuri</span><span class="chip">Thor — Chemistry</span></div>`),
    },
    {
      id: 'people', icon: '👥', title: 'People',
      text: 'Everyone on your board. Your own timetable is in the <b>Timetable</b> tab.',
      steps: [
        'Tap someone’s card to see their whole week.',
        'Tap <b>⋮</b> on a card for the options below.',
        'Tap <b>mutual friends</b> under a name to see who you both know.',
        '<b>People you may know</b> suggests students who share friends with you. Tap <b>✕</b> to remove one.',
        '<b>Pin</b> keeps them first in People, Live and Browse. <b>Unpin</b> undoes it.',
        '<b>Edit</b> gives them a nickname only you can see (e.g. “Cap” for Steve).',
        '<b>Delete</b> removes them from your board, after you confirm.',
        'Tap your own name at the top (<b>✎</b>) to change how your name shows to others.',
      ],
      pic: shot(`
        <div class="ab-cards ab-people">
          ${['Tony','Natasha','Cap','Peter'].map(n => `<div class="ab-person">${n}<span class="ab-tools">⋮</span></div>`).join('')}
        </div>`),
    },
    {
      id: 'games', icon: '🎮', title: 'Games',
      text: 'Short games with the friends on FreeBoard, or against JD-bot.',
      steps: [
        'Open <b>You → Games</b>, pick a game, then tap <b>Challenge</b> next to a friend. They have 10 minutes to accept.',
        '<b>Hand Cricket:</b> both pick 0 to 10 in secret. The same number means out, even 0 and 0. Otherwise the batter’s number is added, and a batter who picks 0 gets the bowler’s number. Call the toss first: heads, tails, odd or even. Each innings starts with a trial ball that doesn’t count. Careful with JD-bot: it watches your last numbers, so don’t repeat them.',
        '<b>Rock Paper Scissors:</b> best of 3 or best of 5. Ties don’t count.',
        'You can close a game and come back to it. If nobody plays for 24 hours it closes, and nobody loses. Leaving a game that has begun means your friend wins.',
        '<b>Imposter</b> is for a group in the same place. Pick friends or one of your groups. When they’ve joined, tap <b>Give cards</b>. Everyone holds their own card to see the secret word, except the imposter. Say one word each, talk, vote out loud, then the host taps <b>Show who it was</b>.',
        '<b>Mafia</b> needs 6 to 14 players and a narrator, who doesn’t play. When they’ve joined, tap <b>Choose characters</b>, then give them out. Everyone holds their own card to see who they are. The narrator’s phone shows what to say each night. You vote out loud. When it’s over, the host taps <b>Show everyone’s characters</b>.',
        'Your scores against friends are at the bottom of Games. <b>Clear all</b> starts your list again from 0. Your friends keep theirs.',
        'Don’t want challenges or invites? Tap the settings icon in Games.',
      ],
    },
    {
      id: 'groups', icon: '🏷', title: 'Groups',
      text: 'Your own shortcuts — like Hostellers, Class or Cricket team. Only you can see them.',
      steps: [
        'In <b>People</b>, tap <b>+ New group</b>, name it and tick people (you can include yourself).',
        'Tap a group in <b>Live Now</b>, <b>Browse</b> or <b>People</b> to show only those people. <b>All</b> shows everyone again.',
        'In <b>Free Together</b>, tapping a group ticks all its members at once.',
        'Tap <b>✎</b> next to a group to rename it, add or remove people, or delete it.',
      ],
      pic: shot(`
        <div class="group-bar ab-groupbar">
          <span class="gbar-label">Show</span>
          <span class="gchip"><span class="gchip-main">All <span class="gchip-n">8</span></span></span>
          <span class="gchip sel"><span class="gchip-main">Avengers <span class="gchip-n">4</span></span><span class="gchip-edit">✎</span></span>
          <span class="gchip"><span class="gchip-main">Hostellers <span class="gchip-n">3</span></span><span class="gchip-edit">✎</span></span>
          <span class="gchip-new">+ New group</span>
        </div>`),
    },
    {
      id: 'together', icon: '💛', title: 'Free Together',
      text: 'Find a time when a whole group of you is free — for a meet-up, project or match.',
      steps: [
        'Tick 2 or more people, or tap a group, or use <b>Select All</b>.',
        'FreeBoard lists every period, day by day, when <i>all</i> of them are free.',
        '<b>Deselect</b> clears all the ticks.',
      ],
      pic: shot(`
        <div class="ab-pills">${['Tony','Natasha','Bruce'].map(n => `<span class="who-chip on">☑ ${n}</span>`).join('')}<span class="who-chip">☐ Thor</span></div>
        <div class="ab-lbl">Monday</div>
        <div><span class="slotcard">🕒 09:45 – 10:45</span><span class="slotcard">🕒 02:00 – 03:00</span></div>`),
    },
    {
      id: 'appearance', icon: '🎨', title: 'Change the look',
      text: 'Pick a theme, font and text size. It only changes FreeBoard on the device you’re using.',
      steps: [
        'Tap the <b>palette</b> button next to <b>⚙</b> at the top of the page.',
        'Tap a theme to preview it right away. <b>Doomsday</b> is the special edition, with its own launch screen and tap effect.',
        'Choose <b>Custom…</b> to pick your own background and highlight colours.',
        'Pick a font and text size, then tap <b>Apply</b>. <b>Reset</b> brings back Classic Green.',
      ],
    },
    {
      id: 'share', icon: '🔗', title: 'Share your timetable with your class',
      text: 'Same section, same timetable. Set it up once and send everyone a link.',
      steps: [
        'Open <b>Timetable</b> and tap <b>Share with your class</b>.',
        'Give it a name, like “Section E · Semester 2”, and tap <b>Share to WhatsApp</b> or <b>Copy link</b>.',
        'Classmates open it, see the timetable, and tap <b>Copy into my timetable</b>. It works for people new to FreeBoard too.',
        'They only see your subjects and period times, never your friends or notes. Fix a mistake and the link shows the fix. <b>Stop sharing</b> turns the link off.',
      ],
    },
    {
      id: 'privacy', icon: '🔒', title: 'Privacy & account',
      text: '',
      steps: [
        'Only people you have <b>accepted</b> can see your timetable.',
        '<b>You → Timetable privacy</b> decides who sees your subjects, and whether you show in mutual friends and suggestions.',
        'Nicknames and groups are private — only you see them.',
        '<b>log out</b> is under your name at the top right.',
        'Something not working? <b>You → Report a problem</b>. The reply shows in the same place.',
        'Got an idea? <b>You → Send a suggestion</b> goes straight to the developer.',
        'Want to leave? <b>You → Delete account</b> erases everything for good. It asks you to type your username first.',
      ],
    },
    {
      id: 'dev', icon: '👨‍💻', title: 'Meet the developer',
      text: '',
      steps: [
        'Open <b>You → About the developer</b> for the portfolio, LinkedIn and GitHub.',
      ],
    },
  ];

  const seen = () => { try{ return localStorage.getItem(SEEN_KEY) === UPDATES_VERSION; }catch(e){ return true; } };
  const markSeen = () => { try{ localStorage.setItem(SEEN_KEY, UPDATES_VERSION); }catch(e){} };

  function guideHtml(){
    return `
      <div class="ab-site">
        <span class="ab-site-ic" aria-hidden="true">🌐</span>
        <div class="ab-site-t"><small>FreeBoard's website</small><a href="https://freeboard.website" target="_blank" rel="noopener">freeboard.website</a></div>
        <button type="button" class="ab-site-copy" data-copysite>Copy link</button>
      </div>
      <p class="ab-lead">Everything FreeBoard can do, in a few short steps. Tap a topic to jump to it.</p>
      <div class="ab-toc">${GUIDE.map(g => `<button type="button" data-jump="${g.id}">${g.icon} ${g.title}</button>`).join('')}</div>
      ${GUIDE.map(g => `
        <section class="ab-sec" id="ab-${g.id}">
          <h4><span class="ab-ic">${g.icon}</span>${g.title}</h4>
          ${g.text ? `<p class="ab-text">${g.text}</p>` : ''}
          ${g.pic || ''}
          <ol class="ab-steps">${g.steps.map(s => `<li>${s}</li>`).join('')}</ol>
        </section>`).join('')}`;
  }

  function updatesHtml(){
    return `
      <p class="ab-lead">Latest updates — January 2027</p>
      ${UPDATES.map(u => `
        <section class="wn-item">
          <div class="wn-head"><span class="wn-tag">${u.tag}</span><h4>${u.title}</h4></div>
          <p class="wn-intro">${u.intro}</p>
          ${u.points.length ? `<dl class="wn-points">${u.points.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
        </section>`).join('')}`;
  }

  function build(){
    const nav = document.querySelector('nav.tabs');
    if (!nav || document.getElementById('whatsNewBtn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'whatsNewBtn';
    btn.className = 'whatsnew-btn' + (seen() ? '' : ' unseen');
    btn.title = 'About FreeBoard — how to use it & what’s new';
    btn.setAttribute('aria-label', 'About FreeBoard');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r="0.6" fill="currentColor"/></svg>`;
    // Sit at the right end of the tab bar, but outside <nav> so the tab-switching code
    // (which wires every button inside nav.tabs) never treats it as a tab.
    const row = document.createElement('div');
    row.className = 'tabs-row';
    nav.parentNode.insertBefore(row, nav);
    row.appendChild(nav);
    row.appendChild(btn);

    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.id = 'whatsNewModalBg';
    bg.innerHTML = `
      <div class="modal about-modal" role="dialog" aria-labelledby="aboutTitle">
        <div class="modal-head">
          <h3 id="aboutTitle">About FreeBoard</h3>
          <button class="modal-close" type="button" id="whatsNewClose" aria-label="Close">✕</button>
        </div>
        <div class="ab-tabs" role="tablist">
          <button type="button" role="tab" class="ab-tab active" data-abtab="guide" aria-selected="true">📖 How to use FreeBoard</button>
          <button type="button" role="tab" class="ab-tab ${seen() ? '' : 'unseen'}" data-abtab="new" aria-selected="false">✨ What's new</button>
        </div>
        <div class="ab-body" id="aboutBody"></div>
        <div class="modal-actions"><button class="btn primary" type="button" id="whatsNewOk">Got it</button></div>
      </div>`;
    document.body.appendChild(bg);

    const body = document.getElementById('aboutBody');
    const show = (tab) => {
      bg.querySelectorAll('.ab-tab').forEach(t => {
        const on = t.dataset.abtab === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', String(on));
      });
      body.innerHTML = tab === 'guide' ? guideHtml() : updatesHtml();
      body.scrollTop = 0;
      bg.querySelector('.about-modal').scrollTop = 0;
      if (tab === 'new'){
        markSeen();
        btn.classList.remove('unseen');
        bg.querySelector('[data-abtab="new"]').classList.remove('unseen');
      }
      const cp = body.querySelector('[data-copysite]');
      if (cp) cp.onclick = async () => {
        try { await navigator.clipboard.writeText('https://freeboard.website'); cp.textContent = 'Copied ✓'; }
        catch (_) { window.prompt('Copy the link', 'https://freeboard.website'); }
        setTimeout(() => { cp.textContent = 'Copy link'; }, 1800);
      };
      body.querySelectorAll('[data-jump]').forEach(j => j.onclick = () =>
        document.getElementById('ab-' + j.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    };
    bg.querySelectorAll('.ab-tab').forEach(t => t.onclick = () => show(t.dataset.abtab));

    const close = () => closeModalBg('whatsNewModalBg');
    // Unseen updates? open on "What's new"; otherwise on the guide.
    btn.onclick = () => { show(seen() ? 'guide' : 'new'); openModalBg('whatsNewModalBg'); };
    document.getElementById('whatsNewClose').onclick = close;
    document.getElementById('whatsNewOk').onclick = close;
    bg.addEventListener('click', e => { if (e.target === bg) close(); });
  }

  build();
})();
