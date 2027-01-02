// JD, FreeBoard's chatbot, part 1: understanding the question (Dec 2026).
// Plain rules, no AI service and no key: it looks for names, days, times and a few key words, and
// says which kind of question it is. ask.js then finds the answer in the timetables you can see.
// Nothing here touches the page or the internet.
//
// FBAsk.parse(text, ctx) → { intent, people, me, group, day, time, topic, unknown, choices }
//   ctx = { people: [{ id, names: [..] }], groups: [{ id, name }], last }
//   day  = null | 'today' | 'tomorrow' | 'dayafter' | 'Monday'…'Sunday' | 'week'
//   time = null | { kind: 'now' | 'next' | 'then' } | { kind: 'at', t } | { kind: 'after', t } |
//          { kind: 'before', t } | { kind: 'range', a, b } | { kind: 'period', n }     (t, a, b in minutes)
// To teach it a new help question: add a line to TOPICS (here) and its answer to HELP (ask.js).
(function(root){
  const SPELL = root.FBSpell || (typeof require !== 'undefined' ? require('./ask-spell.js') : null);
  const WEEK = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const NUM = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12 };
  const ORD = { first:1, second:2, third:3, fourth:4, fifth:5, sixth:6, seventh:7, eighth:8, ninth:9, tenth:10 };

  // Questions that are always about how FreeBoard works, even with words like "who", "when" or "today" in them.
  const SURE = [
    ['price',     /\b(free ?board|this app|the app)( is| really| always| completely)* free$|\b(is|are) (free ?board|this app|the app) (\w+ )?(free|paid)\b|\b(cost|price|pay|paid|money|subscription)\b/],
    ['gamestop',  /\b(off|stop|block|disable|dont want|do not want|no more|who can)\b.*\b(challeng\w*|games?|game invites?)\b|\bgames? settings?\b/],
    ['scores',    /\b(clear|delete|reset|remove|see|where|my)\b.*\bscores?\b/],
    ['gameinfo',  /\bhow many (games|challenges|matches|times)\b|\bgames? limit\b|\bhow long\b.*\b(games?|challenge)\b|\b(leave|quit|exit) (a |the |my )?game\b/],
    ['rooms',     /\b(close|leave|exit|quit|remove|join)\b.*\brooms?\b/],
    ['mafiaroles', /\b(detective|jester|vigilante|villagers?|god ?father|serial killer)\b|\bmafia (roles?|characters?|doctor)\b|\bdoctor\b.*\bmafia\b|\b(roles?|characters?) (in|of|for) mafia\b/],
    ['mafia',     /\bmafia\b|\bnarrator\b/],
    ['imposter',  /\bimpost[eo]rs?\b/],
    ['cricket',   /\bhand ?cricket\b/],
    ['tictactoe', /\btic ?tac ?toe\b|\bxo game\b|\bbot\b.*\b(easy|easier|medium|hard|harder|level)\b|\b(easy|medium|hard) (bot|level|mode)\b/],
    ['rps',       /\brock paper\b|\bstone paper\b/],
    ['jdbot',     /\bjd ?-?bot\b|\bplay (alone|solo|by myself|with (you|jd|a bot|the bot|bot|computer))\b|\bagainst (the |a )?(you|jd|bot|computer)\b|\bsingle player\b/],
    ['notifyoff', /\b(off|stop|disable|mute|dont want|do not want)\b.*\bnotif\w*/],
    ['notifyfix', /\bspam\b|\b(test|missing|late)\b.*\bnotif\w*|\bnotif\w*\b.*\b(not|isnt|arent|wont|dont|didnt|never|stopped|late|delayed|missing|chrome|browser|problem)\b|\b(not|dont|didnt|no|never)\b.*\bnotif\w*/],
    ['board',     /\bwho( all)? (is|are) (there )?on my board$/],
    ['closefriends', /\bclose friends?\b/],
    ['react',     /\breact(ions?|ed|ing)?\b|\bdouble ?tap\b/],
    ['noteseen',  /\bwho\b.*\b(see|sees|saw|seen|view)\b.*\bnotes?\b/],
    ['peek',      /\bpeek\b|\blong ?press\b|\bpress and hold\b/],
    ['username',  /\b(forgot|forget|change|edit|update|what is|where is)\b.*\b(user ?name|user ?id)\b/],
    ['live',      /\bhow (fast|often|quick|quickly|soon)\b.*\b(update|updates|change|changes|refresh|show)\b|\b(live updates?|refresh|reload)\b/],
    ['website',   /\b(website|site|app|free ?board) (link|address|url)\b|\blink (of|to|for) (the )?(website|site|app|free ?board)\b|\bwebsite\b/],
    ['lunch',     /\b(add|set|mark|put)\b.*\b(lunch|break)( time)?( as free)?$/],
    ['announce',  /\bannouncements?\b/],
    ['data',      /\b(data|information)\b.*\b(safe|private|secure|store|stored|save|saved)\b|\b(safe|secure)\b.*\b(data|free ?board|app)\b|\b(free ?board|app)\b.*\b(safe|secure)\b|\b(questions|chats?)\b.*\b(saved|stored|private)\b|\bprivacy policy\b|\b(save|store|read|keep)\b.*\b(my )?(questions|chats?)\b/],
  ];
  // Help questions. Checked top to bottom, so put narrow ones first.
  const TOPICS = [
    ['mutual',    /\bmutuals?\b/],
    ['board',     /\b(on|from|off) my board\b|\bboard counts?\b|\bcan see mine\b|\bsees? mine\b/],
    ['games',     /\bgames?\b|\bchallenges?\b|\bbored\b|\bsomething to play\b|\bplay (with|something)\b|\b(lets|want to|can i) play\b/],
    ['semester',  /\bnew (sem|semester)\b|\bnext (sem|semester)\b/],
    ['saturday',  /\b(add|set|edit)\b.*\bsaturdays?\b|\bsaturday (classes|timetable|schedule)\b/],
    ['layout',    /\b(old|classic|new|original) (look|layout|design)\b|\blayout\b/],
    ['editions',  /\b(doomsday|eclipse|aurora|nebula|premiere|christmas|special edition)s?\b/],
    ['report',    /\b(not|isnt|doesnt|dont|stopped|never) work(s|ing)?\b|\breport (a |an |this )?(problem|bug|issue)\b/],
    ['delete',    /\b(delete|erase|remove)\b.*\baccount\b/],
    ['logout',    /\b(log ?out|sign ?out)\b/],
    ['seen',      /\bwho (can|will|all)?\s*(see|view)s? (my|mine|me)\b|\b(hide|private|privacy)\b/],
    ['classlink', /\b(class|timetable|shared?) link\b.*\b(have|got|use|paste|open|sent)\b|\b(have|got|use|paste|open)\b.*\b(class )?link\b/],
    ['sharelink', /\bshare\b.*\b(timetable|schedule|link|class)\b|\bsend\b.*\bmy timetable\b/],
    ['copy',      /\bcopy\b/],
    ['clear',     /\b(clear|wipe|reset|delete|erase)\b.*\b(timetable|schedule|all)\b/],
    ['timings',   /\b(period|class|college|bell)s? (time|timing|hour)s?\b|\b(change|set|edit|add|remove)\b.*\b(period|timing)s?\b/],
    ['subjects',  /\b(add|edit|change|set|type|remove|delete)\b.*\bsubjects?\b/],
    ['section',   /\b(choose|pick|select|change|set|find|which|my|all|other|another)\b.*\bsections?\b|\bsections? (list|timetable|timetables)\b|\b37 sections\b/],
    ['setup',     /\b(set ?up|setup|set|add|fill|make|create|edit|change|enter|update|put|upload|start)\b.*\b(timetable|time table|schedule|classes)\b|\bquick ?setup\b|\bset ?up\b/],
    ['scan',      /\b(qr|scan|my code|friend code)\b/],
    ['nickname',  /\bnick ?names?\b|\brename\b.*\bfriend\b/],
    ['myname',    /\b(change|edit|update)\b.*\b(my )?(name|username|avatar|photo|picture|profile|pic)\b/],
    ['unfriend',  /\b(remove|delete|unfriend|block)\b.*\b(friend|person|someone|people)\b/],
    ['addfriend', /\b(add|find|invite|search)\b.*\b(friend|friends|people|person|someone|classmate|classmates)\b|\bsend\b.*\brequest\b/],
    ['pin',       /\b(un)?pin(ned|ning|s)?\b/],
    ['requests',  /\b(friend )?requests?\b/],
    ['notify',    /\bnotif(y|ied|ication|ications)\b/],
    ['groups',    /\bgroups?\b/],
    ['notes',     /\bnotes?\b/],
    ['theme',     /\b(themes?|colou?rs?|dark mode|light mode|fonts?|text size|appearance|look|christmas|doomsday)\b/],
    ['install',   /\b(install|download|home ?screen|app store|play store|apk)\b|\b(get|where is|is there) (the |an )?(app|android app|iphone app)\b/],
    ['known',     /\bpeople (i|you) (may|might) know\b|\b(friends?|people) suggestions?\b|\bsuggest(ed|s|ing)? (me |some |new )*(friends?|people|classmates?)\b|\bfind (new |my )*(friends|classmates|people)\b/],
    ['mutual',    /\bmutuals?\b|\b(friends?|people) in common\b|\bcommon friends?\b/],
    ['addback',   /\b(add|follow)( them| him| her| someone| people)? back\b/],
    ['developer', /\bwho (is |has |have )?(made|make|makes|built|build|created|create|developed|develop|coded|designed|owns|own) (this|it|you|jd|free ?board|the (app|site|website))\b|\bwho is (the |your )?(developer|creator|owner|maker)\b|\babout (the )?developer\b|\b(portfolio|linkedin|github)\b/],
    ['report',    /\b(bugs?|report|complain|complaint|problems?|issues?|broken|(not|isnt|doesnt|dont|stopped) work(s|ing)?)\b/],
    ['suggest',   /\b(suggestion|suggest|feedback|idea|ideas|developer|contact)\b/],
    ['offline',   /\b(offline|no internet|without internet)\b/],
    ['together',  /\bfree together\b/],
    ['browse',    /\bbrowse\b/],
    ['gestures',  /\b(gestures?|swipe|swiping)\b/],
    ['news',      /\b(what is new|new features?|updates?)\b/],
  ];

  // Words that are never someone's name.
  const VOCAB = new Set(('a about above add after afternoon afterwards again all alone already also am an and any anybody anyone anything are around as ask at available avail away ' +
    'section sections imposter impostor mafia narrator detective jester vigilante villager villagers godfather serial killer role roles character characters rules room hand bored level easy medium hard website link app data safe spam notification notifications username mutual board announcement announcements layout semester bot challenge game games rock paper scissors tic tac toe be because before best better between both break busy but by call called can cancel canceled cancelled canteen catch chat check chill class classes clock coffee college come common could cse ' +
    'day days did do does doing done dont during each eat else empty end evening ever every everybody everyone everything extra fast find finish finished first food for free freeboard friend friends friday from full fun gap game get getting ' +
    'give go going good got group groups guys had hall hang hangout happening has have having he hello help her here hey hi him his hostel hour hours how i idea if in into is isnt it its join just know lab lab last late later leisure lets let library like list long look lunch ' +
    'make many mark match maybe me meet meeting meetup might mine minute minutes monday more morning most much my myself name need new next no nobody none noon not now ' +
    'occupied of off ok okay on one only open or other our out over party people period periods person plan plans play please pm possible put question quick right room ' +
    'same saturday say schedule second see send set share she should show slot slots so some somebody someone something soon still study subject subjects sunday sure ' +
    'take talk teacher tell than thank thanks that the their them then there these they thing think third this those thursday till time times timetable today together tomorrow tonight too tuesday ' +
    'until up us use vacant view want was watch we wednesday week weekend well were what whatsapp when where which while who whole whom whose why will with without wont work working would yes yesterday you your ' +
    'month year reading exam holiday assignment project practice cricket football movie tea snacks breakfast dinner class cancelled got canteen').split(/\s+/));

  /* ------------------------------------------------------------ tidy the text */
  function tidy(raw){
    let s = ' ' + String(raw || '').toLowerCase().replace(/[\u2018\u2019\u02bc`]/g, "'") + ' ';
    s = s.replace(/\b([ap])\.\s?m\b\.?/g, '$1m').replace(/(\d)\s*[.:]\s*(\d\d)\b/g, '$1:$2')
      .replace(/\bo'? ?clock\b/g, ' oclock ').replace(/\btime ?table\b/g, 'timetable').replace(/\btoget?her\b/g, 'together');
    s = s.replace(/\b(who|what|when|where|how)'?s\b/g, '$1 is').replace(/\bi'?m\b/g, 'i am').replace(/\b(they|we|you)'?re\b/g, '$1 are')
      .replace(/\b(is|are|do|does|has|have|ca|wo)n'?t\b/g, (m, a) => ({ ca: 'can', wo: 'will' }[a] || a) + ' not').replace(/\blet'?s\b/g, 'lets')
      .replace(/([a-z])'s\b/g, '$1 ').replace(/[^a-z0-9:\u0b80-\u0bff\-]+/g, ' ');
    // short forms, common slips and a few Tamil words typed in English
    const swap = { tmrw:'tomorrow', tmr:'tomorrow', tmrrw:'tomorrow', tmw:'tomorrow', tomo:'tomorrow', tomorow:'tomorrow', tommorow:'tomorrow', tommorrow:'tomorrow', tomorrows:'tomorrow', '2moro':'tomorrow', '2mrw':'tomorrow', nalaiku:'tomorrow', naalaiku:'tomorrow', nalaikku:'tomorrow',
      tdy:'today', todays:'today', '2day':'today', inniku:'today', innaiku:'today', innaikku:'today', ippo:'now', ipo:'now', ippa:'now', rn:'now', currently:'now', presently:'now',
      apram:'after', aprom:'after', apuram:'after', appuram:'after', munnadi:'before', munnaadi:'before', maniku:'oclock', manikku:'oclock', mani:'oclock', irukan:'', irukanga:'', irukkanga:'', iruka:'', irukka:'', irukkan:'', irukeengala:'', aa:'', ah:'', la:'in', evlo:'how', yaarellam:'who', ellarum:'everyone', ellorum:'everyone', naanum:'and i', nanum:'and i', illa:'not', yen:'my', ennoda:'my', yaaru:'who', yaru:'who', yaar:'who', yar:'who', eppo:'when', epo:'when', eppa:'when', naan:'i', enaku:'me', enakku:'me', whos:'who is', wen:'when', u:'you', r:'are', n:'and', '&':'and', plz:'please', pls:'please',
      anyones:'anyone', evryone:'everyone', frnds:'friends', frnd:'friend', frends:'friends', frens:'friends', bro:'', da:'', dei:'', machan:'', macha:'', dude:'', hrs:'hour', hr:'hour', mins:'minutes',
      mon:'monday', tue:'tuesday', tues:'tuesday', wed:'wednesday', weds:'wednesday', thu:'thursday', thur:'thursday', thurs:'thursday', fri:'friday', sat:'saturday', wensday:'wednesday', wenesday:'wednesday', thrusday:'thursday',
      mondays:'monday', tuesdays:'tuesday', wednesdays:'wednesday', thursdays:'thursday', fridays:'friday', saturdays:'saturday', sundays:'sunday' };
    let t = s.trim().split(/\s+/).map(w => (w in swap ? swap[w] : w)).join(' ').replace(/\s+/g, ' ').trim();
    // Tamil order: "2 maniku apram", "lunch apram", "hostellers la"
    t = t.replace(/\b(\d{1,2}(?::\d\d)?)( oclock)? (after|before)(?= who| free| anyone|$)/g, '$3 $1').replace(/\blunch (after|before)\b/g, '$1 lunch').replace(/\bclass not\b/g, 'class cancelled');
    // "at two", "two pm", "third period" → digits
    const nw = Object.keys(NUM).join('|'), ow = Object.keys(ORD).join('|');
    t = t.replace(new RegExp(`\\b(${ow}) (period|hour|class)\\b`, 'g'), (m, a) => `period ${ORD[a]}`)
      .replace(/\b(\d{1,2})(st|nd|rd|th) (period|hour|class)\b/g, 'period $1').replace(/\bp ?(\d{1,2})\b(?!:)/g, 'period $1')
      .replace(new RegExp(`\\b(at|after|before|from|to|till|until|by|around|period|between|past|and) (${nw})\\b(?! (of|friend|friends|people|person))`, 'g'), (m, a, b) => `${a} ${NUM[b]}`)
      .replace(new RegExp(`\\b(${nw})(?= (oclock|am|pm|thirty|fifteen))`, 'g'), (m, a) => NUM[a])
      .replace(/\b(\d{1,2}) thirty\b/g, '$1:30').replace(/\b(\d{1,2}) fifteen\b/g, '$1:15')
      .replace(/\bhalf past (\d{1,2})\b/g, '$1:30').replace(/\bquarter past (\d{1,2})\b/g, '$1:15')
      .replace(/\b(\d{1,2}):?(\d\d)?(am|pm)\b/g, (m, h, mm, ap) => `${h}${mm ? ':' + mm : ''} ${ap}`)
      .replace(/(\d)-(\d)/g, '$1 to $2').replace(/-/g, ' ').replace(/\s+/g, ' ');
    return t.trim();
  }

  /* ------------------------------------------------------------ times and days */
  // College hours: 1 to 7 with no am/pm means the afternoon.
  function clock(h, m, ap){
    h = +h; m = +(m || 0); if (h > 23 || m > 59) return null;
    if (ap === 'pm' && h < 12) h += 12; else if (ap === 'am' && h === 12) h = 0; else if (!ap && h >= 1 && h <= 7) h += 12;
    return h * 60 + m;
  }
  const T = '(\\d{1,2})(?::(\\d\\d))?(?: (?:oclock ?)?(am|pm))?(?: oclock)?';
  function findTime(s){
    let m;
    const cut = (x, time) => ({ time, rest: s.replace(x, ' ').replace(/\s+/g, ' ').trim() });
    if ((m = s.match(new RegExp(`\\b(?:between|from)? ?${T} (?:to|and|till|until) ${T}\\b`)))){
      const b = clock(m[4], m[5], m[6]); let a = clock(m[1], m[2], m[3] || (m[6] === 'am' ? 'am' : ''));
      if (a !== null && b !== null && a < b) return cut(m[0], { kind: 'range', a, b });
    }
    if ((m = s.match(/\bperiod (\d{1,2})\b/))) return cut(m[0], { kind: 'period', n: +m[1] });
    if ((m = s.match(new RegExp(`\\b(after|from|past|since) ${T}\\b`)))){ const t = clock(m[2], m[3], m[4]); if (t !== null) return cut(m[0], { kind: 'after', t }); }
    if ((m = s.match(new RegExp(`\\b(before|till|until) ${T}\\b`)))){ const t = clock(m[2], m[3], m[4]); if (t !== null) return cut(m[0], { kind: 'before', t }); }
    if ((m = s.match(new RegExp(`\\b(?:at|by|around|about|for) ${T}\\b(?! (?:friends?|people|persons?|of|minutes|hours?))`)))){ const t = clock(m[1], m[2], m[3]); if (t !== null) return cut(m[0], { kind: 'at', t }); }
    if ((m = s.match(/\b(\d{1,2})(?::(\d\d))(?: (am|pm))?\b/)) || (m = s.match(/\b(\d{1,2})()(?: (am|pm)| oclock(?: (am|pm))?)\b/))){ const t = clock(m[1], m[2], m[3] || m[4]); if (t !== null) return cut(m[0], { kind: 'at', t }); }
    if ((m = s.match(/\b(after|post) lunch\b/))) return cut(m[0], { kind: 'after', t: 780, word: 'after lunch' });
    if ((m = s.match(/\bbefore lunch\b/))) return cut(m[0], { kind: 'before', t: 720, word: 'before lunch' });
    if ((m = s.match(/\b(at|for|during|in)? ?(the )?lunch( time| break)?\b/))) return cut(m[0], { kind: 'range', a: 720, b: 840, word: 'around lunch' });
    if ((m = s.match(/\b(in |this )?(the )?morning\b/))) return cut(m[0], { kind: 'before', t: 720, word: 'in the morning' });
    if ((m = s.match(/\b(in |this )?(the )?afternoon\b/))) return cut(m[0], { kind: 'after', t: 720, word: 'in the afternoon' });
    if ((m = s.match(/\b(in |this )?(the )?(evening|tonight)\b/)) || (m = s.match(/\bafter (college|classes)\b/))) return cut(m[0], { kind: 'after', t: 945, word: 'in the evening' });
    if ((m = s.match(/\b(right |just )?now\b|\bat the moment\b|\bthis (period|hour)\b|\bright away\b/))) return cut(m[0], { kind: 'now' });
    if ((m = s.match(/\b(then|that time|same time|at that time|that period)\b/))) return cut(m[0], { kind: 'then' });
    if ((m = s.match(/\b(in )?(the )?next (period|hour)\b/))) return cut(m[0], { kind: 'next' });
    // a bare hour: "friday 3", "tomorrow 11 who's free"
    if ((m = s.match(/(?:^| )(\d{1,2})(?= |$)(?! (?:friends?|people|persons?|of|minutes|hours?|plus|times|or|more|days?|weeks?))/)) && +m[1] >= 1 && +m[1] <= 12 && (s.match(/\d+/g) || []).length === 1 && /\b(free|busy|available|tomorrow|today|monday|tuesday|wednesday|thursday|friday|class)\b/.test(s)){ const t = clock(m[1]); return cut(m[0], { kind: 'at', t }); }
    if ((m = s.match(/\bfree (\d{1,2})$/))){ const t = clock(m[1]); if (t !== null) return { time: { kind: 'at', t }, rest: s.replace(/ \d{1,2}$/, '') }; }
    return { time: null, rest: s };
  }
  function findDay(s){
    let m; const cut = (x, day) => ({ day, rest: s.replace(x, ' ').replace(/\s+/g, ' ').trim() });
    if ((m = s.match(/\b(the )?day after tomorrow\b/))) return cut(m[0], 'dayafter');
    if ((m = s.match(/\btomorrow\b/))) return cut(m[0], 'tomorrow');
    if ((m = s.match(/\btoday\b|\bthis day\b/))) return cut(m[0], 'today');
    if ((m = s.match(/\b(on |this |next |coming )*(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/))) return cut(m[0], WEEK.find(d => d.toLowerCase() === m[2]));
    if ((m = s.match(/\b(this |the |whole |full |entire |in )*week\b/))) return cut(m[0], 'week');
    return { day: null, rest: s };
  }

  /* ------------------------------------------------------------ names */
  function lev(a, b){
    if (Math.abs(a.length - b.length) > 2) return 9;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++){ const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j-1] + 1, p[j-1] + (a[i-1] === b[j-1] ? 0 : 1)); p = q; }
    return p[b.length];
  }
  // how a name sounds, roughly: helps when someone types "Ritesh" as "Rithesh" or "Karthik" as "Kartik"
  const sound = (w) => w.replace(/ph/g, 'f').replace(/([tdkgbsc])h/g, '$1').replace(/w/g, 'v').replace(/z/g, 's').replace(/ck|q|c/g, 'k').replace(/y/g, 'i').replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiou]/g, '');
  const nameWords = (n) => String(n || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\(you\)/g, '').replace(/[^a-z0-9\u0b80-\u0bff]+/g, ' ').trim().split(/\s+/).filter(Boolean);

  function findPeople(s, raw, people){
    const words = s.split(' '), used = new Array(words.length).fill(false), found = [], choices = [];
    const capital = new Set(); String(raw).split(/\s+/).forEach((w, i) => { if (i && /^[A-Z]/.test(w)) capital.add(w.toLowerCase().replace(/[^a-z0-9]/g, '')); });
    const P = people.map(p => ({ id: p.id, full: [...new Set(p.names.map(n => nameWords(n).join(' ')).filter(Boolean))], parts: [...new Set(p.names.flatMap(nameWords))].filter(w => w.length > 1) }));
    // whole names first, longest first
    P.flatMap(p => p.full.filter(f => f.includes(' ')).map(f => ({ id: p.id, w: f.split(' ') }))).sort((a, b) => b.w.length - a.w.length).forEach(({ id, w }) => {
      for (let i = 0; i + w.length <= words.length; i++) if (w.every((x, j) => words[i + j] === x && !used[i + j])){ w.forEach((_, j) => used[i + j] = true); if (!found.includes(id)) found.push(id); }
    });
    const pick = (i, ids) => {
      ids = [...new Set(ids)]; if (!ids.length) return false;
      used[i] = true;
      if (ids.length === 1){ if (!found.includes(ids[0])) found.push(ids[0]); }
      else if (!ids.some(x => found.includes(x))) choices.push({ word: words[i], ids });
      return true;
    };
    words.forEach((w, i) => {                                   // exact first name / last name / username
      if (used[i] || w.length < 2 || /^\d/.test(w)) return;
      if (VOCAB.has(w) && !capital.has(w)) return;
      const whole = P.filter(p => p.full.includes(w)).map(p => p.id);
      pick(i, whole.length === 1 ? whole : P.filter(p => p.parts.includes(w)).map(p => p.id));
    });
    words.forEach((w, i) => {                                   // close enough: a typo, a short form, or how it sounds
      if (used[i] || w.length < 4 || VOCAB.has(w) || /\d/.test(w)) return;
      if (pick(i, P.filter(p => p.parts.some(x => x.length > w.length && x.startsWith(w))).map(p => p.id))) return;
      if (pick(i, P.filter(p => p.parts.some(x => x.length > 3 && lev(w, x) <= (Math.min(w.length, x.length) >= 7 ? 2 : 1))).map(p => p.id))) return;
      const k = sound(w); if (k.length >= 3) pick(i, P.filter(p => p.parts.some(x => x.length > 3 && x[0] === w[0] && sound(x) === k)).map(p => p.id));
    });
    return { found, choices, rest: words.map((w, i) => used[i] ? '@' : w).join(' ') };
  }
  /* ------------------------------------------------------------ groups */
  // Finds one of the person's own groups. Group names are often ordinary words ("Class", "Cricket",
  // "My Friends"), so those only count when the sentence is clearly about a group: "in class",
  // "the class group", "is cricket free". Returns { id } | { ids } (which one?) | { unknown } | { any: true }.
  const TIMEY = /^(lunch|morning|afternoon|evening|night|today|tomorrow|now|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday|period|next)$/;
  const GWORD = '(?:groups?|gang|team|squad|batch|circle)', ASKS = /\b(free|busy|available|avail|vacant|occupied|members?|who|when|anyone|anybody|everyone|everybody|all|plan|meet)\b/;
  function findGroup(s, groups, people, last){
    const G = (groups || []).map(g => { let k = tidy(g.name).replace(/^(the|my) (?=(?!friends?$|people$).)/, ''); return { id: g.id, k, c: k.replace(/ /g, '') }; }).filter(g => g.c);
    const names = new Set(people.flatMap(p => p.names.flatMap(nameWords))), w = s.split(' ');
    const cut = (i, j, r) => { while (i > 0 && /^(the|my|our|in|from|of|among|within|inside|group|for)$/.test(w[i - 1]) && !(w[i - 1] === 'for' && i < 2)) i--; while (j < w.length && new RegExp(`^${GWORD}$`).test(w[j])) j++; return { ...r, rest: [...w.slice(0, i), '@', ...w.slice(j)].join(' ') }; };
    // is this stretch of words being used as a group? strong = the word "group" or "in/from" is right there
    const cue = (i, j) => {
      let h = i - 1; while (h >= 0 && /^(the|my|our)$/.test(w[h])) h--;
      const after = w[j] || '', before = w[h] || '', said = new RegExp(`^${GWORD}$`).test(after) || before === 'group';
      const prep = /^(in|from|of|among|within|inside)$/.test(before), freeish = /\b(free|busy|available|avail|vacant|occupied|members?)\b/.test(s);
      return { said, prep, strong: said || (prep && freeish), soft: freeish && (/^(is|are)$/.test(before) || h < 0) && /^(free|busy|available|all|now|at|today|tomorrow|both)?$/.test(after) };
    };
    const hits = [];
    for (const g of G) for (let i = 0; i < w.length; i++) for (let j = i + 1; j <= Math.min(w.length, i + g.k.split(' ').length + 2); j++){
      const p = w.slice(i, j), c = p.join(''); if (Math.abs(c.length - g.c.length) > 2) continue;
      const exact = c === g.c || c === g.c + 's' || c + 's' === g.c, near = !exact && c.length >= 5 && !p.every(x => VOCAB.has(x)) && lev(c, g.c) <= (Math.min(c.length, g.c.length) >= 8 ? 2 : 1);
      if (!exact && !near) continue;
      const q = cue(i, j), plain = p.every(x => VOCAB.has(x) || /^\d+$/.test(x)), person = p.length === 1 && names.has(p[0]);
      if (p.some(x => TIMEY.test(x)) && p.length === 1 && !q.said) continue;         // "free in lunch" is a time
      if (person && !q.strong) continue;                                              // "is Ritesh free" is the friend
      if (near && names.has(p[0]) && !q.strong) continue;
      if (plain && !(q.strong || q.soft || (p.length > 1 && ASKS.test(s)))) continue; // "my class got cancelled"
      hits.push({ g, i, j, rank: (exact ? 10 : 5) + (q.strong ? 3 : 0) + (j - i) });
    }
    if (hits.length){ const h = hits.sort((a, b) => b.rank - a.rank)[0]; return cut(h.i, h.j, { id: h.g.id }); }

    // part of a name: "in cricket" for "Cricket team 2026", "section e" for "CSE Section E"
    const m = s.match(new RegExp(`\\b(?:in|from|of|among|within|inside)(?: the| my| our)? ([^@]+?)(?: ${GWORD})?(?= (?:now|right|at|on|today|tomorrow|after|before|free|busy|available|is|are|between|next|this|period|then|during|have)\\b|$)`)) || s.match(new RegExp(`\\bgroup ([a-z0-9 ]+?)(?= (?:now|at|on|today|tomorrow|after|before|free|is|are)\\b|$)`)) || s.match(new RegExp(`(?:^|\\b(?:is|are|the|my|when is|when are|show|with) )([a-z0-9]+(?: [a-z0-9]+)?) ${GWORD}\\b`));
    const saysGroup = /\bgroups?\b/.test(s);
    if (m && (saysGroup || /\b(free|busy|available|avail|members?)\b/.test(s))){
      const said = m[1].split(' ').filter(x => !/^(the|my|our|a|this|that|which|any|each|every|all|other|same|these|those|is|are|in|who|free|group|groups)$/.test(x)), at = w.indexOf(m[1].split(' ')[0], Math.max(0, s.slice(0, m.index).split(' ').length - 1));
      if (said.length && !said.every(x => TIMEY.test(x) || /^\d/.test(x))){
        let part = G.filter(g => { const k = g.k.split(' '); return said.every(x => k.some(y => y === x || (x.length > 3 && y.startsWith(x)))); });
        const kind = (m[0].match(new RegExp(` (${GWORD})\\b`)) || [])[1]; if (part.length > 1 && kind && part.some(g => g.k.split(' ').includes(kind))) part = part.filter(g => g.k.split(' ').includes(kind));
        const i = Math.max(0, at), j = i + m[1].split(' ').length;
        if (part.length === 1) return cut(i, j, { id: part[0].id });
        if (part.length > 1) return cut(i, j, { ids: part.map(g => g.id) });
        if (!said.some(x => names.has(x) || /^\d/.test(x)) && (new RegExp(`${GWORD}\\b`).test(s) || !said.some(x => VOCAB.has(x)))) return cut(i, j, { unknown: said.join(' ') });
      }
    }
    // "in my group", "this group": which one?
    if (saysGroup && ASKS.test(s) && !/\b(groups|new group|make|create|add|delete|edit|how (do|can|to))\b/.test(s)){
      const i = w.indexOf('group'); if (last && last.group && /\b(this|that|same|the) group\b/.test(s)) return cut(i, i + 1, { id: last.group });
      return cut(i, i + 1, G.length === 1 ? { id: G[0].id } : { any: true });
    }
    return { id: null, rest: s };
  }

  /* ------------------------------------------------------------ the question */
  const FILL = /\b(and|what|how|about|ok|okay|so|also|for|on|at|in|the|is|are|please|then|or|but|hey|too|as|well|of|to|with|can|you|tell|show|me)\b|@/g;

  const KEEPS = ['who', 'status', 'personfree', 'day', 'common', 'members'];
  // parse = fix the spelling, read the question, then report what was corrected or couldn't be read
  function parse(raw, ctx){
    const fx = { fixed: [], unread: [], days: null }, r = read(raw, ctx, fx);
    r.fixed = fx.fixed; r.unread = [];
    if (['unknown', 'help', 'hi', 'thanks', 'about', 'stranger', 'whichgroup'].includes(r.intent)) return r;
    if (fx.days) return { intent: 'whichday', base: { ...r, fixed: [] }, days: fx.days.map(d => WEEK.find(x => x.toLowerCase() === d)), people: r.people, fixed: [], unread: [] };
    const odd = fx.unread.filter(w => !(r.words || '').split(' ').includes(w) || r.intent === 'who');
    if (!r.day && odd.some(w => /da?y$/.test(w) || new RegExp(`\\bon ${w}\\b`).test(fx.s))) return { intent: 'whichday', word: odd[0], base: { ...r, fixed: [] }, days: WEEK.slice(0, 5), people: r.people, fixed: [], unread: [] };
    r.unread = odd; return r;
  }
  function read(raw, ctx, fx){
    ctx = ctx || {}; const last = ctx.last || null, out = { intent: 'unknown', people: [], me: false, group: null, day: null, time: null, raw };
    let s = tidy(raw).replace(/\bj d\b/g, 'jd'); if (!s) return out;
    // "hey JD, who's free?": that's the chatbot's own name, unless a friend goes by JD
    const friendJD = (ctx.people || []).some(p => p.names.some(n => nameWords(n).includes('jd')));
    s = s.replace(/^((?:hi+|hey+|hello|yo|ok|okay|vanakkam|thanks|thank you|good (?:morning|afternoon|evening)) )jd\b ?/, '$1').trim();
    if (!friendJD){
      s = s.replace(/^jd (?=.)/, '').replace(/(thanks|thank you|now|today|tomorrow|free|lunch|week|\d|hi|hey|hello|please) jd$/, '$1');
      if (s === 'jd') return Object.assign(out, { intent: 'hi' });
    }
    if (s.split(' ').length > 2) s = s.replace(/^(hey+|hi+|hello|ok|okay) /, '');
    if (SPELL){
      const names = [...(ctx.people || []).flatMap(p => p.names.flatMap(nameWords)), ...(ctx.groups || []).flatMap(g => tidy(g.name).split(' '))].filter(w => !VOCAB.has(w));
      const f = SPELL.fix(s, { names, vocab: VOCAB }); fx.fixed = f.fixed; fx.days = f.days; fx.s = f.s;
      s = tidy(f.s); fx.unread = f.unread;
    }
    const g = findGroup(s, ctx.groups, ctx.people || [], last); out.group = g.id || null;
    const people = findPeople(g.rest, raw, ctx.people || []);
    const tm = findTime(people.rest), dy = findDay(tm.rest);
    if (fx.unread) fx.unread = fx.unread.filter(w => (' ' + people.rest + ' ').includes(` ${w} `));     // not a name or group after all
    out.people = people.found; out.choices = people.choices; out.time = tm.time; out.day = dy.day;
    const q = dy.rest.replace(/\b(show|tell|give|let) me\b/g, '$1').replace(/\bcan you\b/g, '').replace(/\s+/g, ' ').trim();
    const has = (re) => re.test(q);
    const meWord = has(/\b(me|i|my|mine|we|us|our|myself)\b/);
    const free = has(/\b(free|freee|fre|available|avail|vacant|leisure|gaps?|not busy|no class(es)?)\b/), busy = !free && has(/\b(busy|occupied|in class|having class|not free)\b/) || has(/\bnot (free|available)\b/);
    const when = has(/\b(when|what time|which (time|period|day|slot|hour)|next free|best time|any time|find (me )?a (time|slot|day|period)|good time)\b/);
    const who = has(/\b(who|anyone|anybody|someone|somebody|any (friend|friends|one)|which (friend|friends|people)|how many|everyone|everybody|nobody|whom)\b/);
    const all = has(/\b(everyone|everybody|all my friends|all of us|we all|all friends|most people|most friends)\b/);
    const together = has(/\b(together|both|common|meet|meetup|meeting|hang ?out|hang|catch up|plan|plans)\b/) || all;
    const table = has(/\b(timetable|schedule|classes|periods|day)\b/);
    const what = has(/\b(what|which (class|subject)|where|doing|have|has|having|subject)\b/) || has(/\bnext class\b/);
    const n = out.people.length, dayGiven = !!(out.day || out.time);
    if (n && !out.time && !out.day && last && has(/\bthen\b/)) out.time = { kind: 'then' };
    if (out.time && out.time.kind === 'then'){ out.day = out.day || (last && last.day) || null; out.time = (last && last.time) || { kind: 'now' }; }
    const done = (intent, more) => Object.assign(out, { intent }, more);

    // how to…
    const asksHow = has(/^(please )?(how (do|can|to|does|should|did)|where (do|can|is|are)|help|open|i want to|i need to|can i|could i|show how|teach|guide|what does|explain|change|add|edit|delete|remove|install|scan|copy|share|clear|log|sign|create|make|turn|enable|disable|switch|set|setup|quick|use|find|invite|hide|send|report|paste|rename)\b/);
    // groups: which one, one I don't know, or a question about all of them
    if (/\b(what|which|show|list|see|my) (are )?(all )?(the |my )?groups\b/.test(s) && !/\b(how|make|create|add|delete|edit)\b/.test(s) || /\b(each|every) group\b/.test(s)) return done('groups');
    if ((g.ids || g.unknown || g.any) && !/\b(how (do|can|to)|make|create|delete|edit|new group)\b/.test(s)) return done('whichgroup', { ids: g.ids, unknown: g.unknown });

    // which Arun?
    if (people.choices.length) return done('choose', { choices: people.choices[0] });

    // about FreeBoard itself, and the games
    if (!n && !out.group){ const sure = SURE.find(([, re]) => re.test(s)); if (sure) return done('help', { topic: sure[0] }); }

    // today-only changes
    if (has(/\b(undo|back to normal|cancel that)\b/) && !has(/\bclass\b.*\bcancel/)) return done('undo');
    if (!has(/\bwho\b/) && !n && !out.group && (has(/\b(cancel|cancelled|canceled|cancels|cancelling|called off|suspended|got free)\b/) || has(/\b(mark|set|show|put|make) (me |myself |that )?(i am )?(as )?(free|available)\b/) || has(/^i am (now )?free\b/) || has(/\b(teacher|sir|mam|maam|prof|professor|staff)\b.*\b(absent|not come|not coming|did not come|on leave|leave)\b/)))
      return done('free', { words: q });
    if (!n && (has(/\b(extra|additional|special|surprise|sudden) (class|period|lab|hour)\b/) || has(/\b(mark|set|show|put|make) (me |myself |that )?(i am )?(as )?busy\b/) || has(/^i am (now )?busy\b/))) return done('busy', { words: q });

    // "notify me when Wanda is free": a setting, not a question about now
    if (has(/\b(notify|notified|notifications?|alert|alerts|remind|be told|let me know)\b/) && has(/\bfree\b/)) return done('help', { topic: 'freealert' });
    if (!n && !out.group){
      const topic = TOPICS.find(([, re]) => re.test(s));
      if (topic && (asksHow || (!free && !busy && !when && !who && !(what && dayGiven)) || ['seen', 'classlink', 'news', 'delete', 'developer', 'mutual', 'addback', 'known'].includes(topic[0]))) {
        if (!(topic[0] === 'groups' && (free || busy || when))) return done('help', { topic: topic[0] });
      }
      if (/^(help|help me|what (can i )?(do|ask)|how (do|does) (you|this|it) work|what (is|are) (you|this)|who (are|is) (you|this|jd)|what is (your name|jd)|your name|are you (an? )?(real )?(ai|bot|robot|chatbot|human|real)|how to use( freeboard| this app| the app| it)?|what is freeboard|guide)$/.test(q.replace(/ please$/, ''))) return done('about');
      if (/^(hi+|hello|hey+|yo|vanakkam|good|good evening|sup|hola)( there| freeboard| bro)?$/.test(q) || /^good$/.test(q)) return done('hi');
      if (/\b(thanks|thank you|thankyou|thx|nandri|ok thanks|great|cool|nice|super|awesome)\b/.test(q) && q.split(' ').length <= 4) return done('thanks');
    }

    // people: what they're asking for
    if (out.group && !n){
      out.me = meWord;
      if (/\bmembers?\b/.test(s) || (/\bwho( all)? (is|are|all)\b/.test(s) && !free && !busy && !out.time && !out.day)) return done('members');
      if (has(/\b(plan|meet|meetup|hang ?out)\b/) && out.time && out.time.kind !== 'now' && !when) return done('plan', { me: true });
      if (when || (table && !free) || (together && !out.time && !who)) return done('common');
      if (free || busy || who) return done('who', { busy });
      if (last && KEEPS.includes(last.intent)) return done(last.intent === 'common' ? 'common' : 'who', { busy: last.busy, day: out.day || last.day, time: out.time || last.time });
      if (!asksHow) return done('who', { busy: false });
    }
    const about = n || (meWord && !who);
    if (n){
      out.me = meWord;
      if (last && last.intent !== 'help' && has(/^(@ )?(and |so |then |ok |okay )*((what|how) about )?(@ ?(and )?)+( then| instead| too)?$/) && !(q === '@' && !has(/about|and/) && !dayGiven)){   // "what about Groot?"
        const i = last.intent === 'who' ? 'status' : last.intent;
        return done(['status','day','personfree','common','plan'].includes(i) ? i : 'personfree', { day: out.day || last.day, time: out.time || last.time || (i === 'status' ? { kind: 'now' } : null), me: last.me });
      }
      if (has(/\b(plan|meet|meetup|hang ?out|hang|catch up|invite)\b/) && out.time && out.time.kind !== 'now' && !when) return done('plan', { me: true });
      if ((together || when || (free && !out.time)) && (n > 1 || meWord || together) && !(out.time && !when && !together)) return done('common', { me: n < 2 || out.me || together && !has(/\bboth\b/) });
      if (out.time && !when) return done('status', { busy });
      if (table || (what && !free)) return done(out.day || table ? 'day' : 'status', out.day || table ? {} : { time: { kind: 'now' } });
      if (when || (free && out.day)) return done('personfree');
      if (free || busy) return done('status', { time: { kind: 'now' }, busy });
      if (!q.replace(FILL, ' ').trim()) return done(out.day ? 'day' : 'personfree');
    }

    // someone who isn't on my board: "is bruce free", "bruce's timetable", "when is bruce free"
    if (!n && !out.group){
      const seen = q.match(/\b(?:is|are|was|does|do|see|show|about|with|view|when is|where is|has|will|find)\s+([a-z\u0b80-\u0bff]{2,})\b/g) || [];
      const cand = seen.map(x => x.split(' ').pop()).concat((q.match(/\b([a-z]{2,}) (?:free|busy|timetable|schedule|available|class)\b/) || []).slice(1)).find(w => !VOCAB.has(w) && w !== '@');
      if (cand && (free || busy || table || when || has(/\b(class|see|meet|plan|with)\b/))) return done('stranger', { unknown: cand });
    }

    if (all && (when || (together && !out.time && !who))) return done('best');
    if (!n && together && (when || has(/\b(we|us|friends)\b/)) && !out.time) return done('best');
    if (who && (free || busy || has(/\b(around|there|here|meet|class)\b/) || dayGiven)) return done('who', { busy: busy || (!free && has(/\bclass\b/)) });
    if (meWord && !who){
      out.me = true;
      if (has(/\bnext class\b/) || (when && has(/\bclass\b/) && !free)) return done('nextclass');
      if (has(/\bnext free\b/) || (free && when) || (free && has(/\bnext\b/))) return done('mynext');
      if (free && out.time) return done('status', { people: ['me'] });
      if (free && has(/\b(am i|are we)\b/)) return done('status', { people: ['me'], time: { kind: 'now' } });
      if (free) return done('mynext');
      if (table || what || busy) return done(out.time ? 'status' : 'day', { people: ['me'] });
    }
    if (has(/\bnext class\b/)) return done('nextclass', { me: true });
    if (has(/\bnext free\b/)) return done('mynext', { me: true });
    if (free && !about) return done(when && !out.time ? 'mynext' : 'who', { busy: false });
    if (busy && !about) return done('who', { busy: true });

    // a follow-up: "tomorrow?", "and at 3?", "who else?"
    if (last && !n){
      const left = q.replace(FILL, ' ').replace(/\b(who|else|instead|same)\b/g, ' ').trim();
      if (!left && (dayGiven || has(/\bwho else\b/))) return done(has(/\bwho else\b/) ? 'who' : last.intent, { people: has(/\bwho else\b/) ? [] : last.people || [], me: last.me, group: last.group, busy: last.busy,
        day: out.day || last.day, time: out.time || (out.day && last.time && last.time.kind === 'now' ? null : last.time) });
    }
    if (!last && dayGiven && !q.replace(FILL, ' ').trim()) return done('who');
    return out;
  }
  root.FBAsk = { parse, tidy, WEEK, dist: SPELL && SPELL.dist };
  if (typeof module !== 'undefined') module.exports = root.FBAsk;
})(typeof window !== 'undefined' ? window : globalThis);
