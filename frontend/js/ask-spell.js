// JD, FreeBoard's chatbot: fixing spelling mistakes (Dec 2026). Runs before ask-brain.js reads a question.
//  • It only corrects towards words JD knows (KEYS) and the names of your own friends and groups.
//  • Ordinary English words (COMMON) are left alone, so "weather" never becomes "where".
//  • Every correction is reported back, so the chat can show what it understood. Nothing is sent anywhere.
//
// FBSpell.fix(text, { names, vocab, last }) → { s, fixed: [[typed, meant]], unread: [words], days: [..] | null }
(function(root){
  // Words JD understands. Earlier = more likely, used when two are equally close.
  const KEYS = ('free who when now today tomorrow friday monday tuesday wednesday thursday saturday sunday after lunch next period class busy everyone anyone both together ' +
    'what where which how group groups timetable cancelled available between before morning afternoon evening week friends friend schedule classes periods next common members right ' +
    'anybody everybody someone plan meet show share theme change setup nickname account install delete subjects subject timings college extra quick then from with about there ' +
    'notes note mafia narrator imposter detective jester cricket games notifications username mutual announcements gestures suggestion logout password request requests offline time have does').split(' ');
  const RANK = new Map(); KEYS.forEach((k, i) => { if (!RANK.has(k)) RANK.set(k, i); });
  const COMMON = new Set(`ability able about above abstract academic access according account across act action active activity actually add added addition address ads adult advanced advertise advice africa after again against age agency agent agents ago agreement aid air airport album all allow allows almost along already also although always amazon america american among amount anal analysis and animal animals annual another answer answers anti any anyone anything apple apply approach approved april archive archives are area areas around art article articles artist artists arts asia asian ask asked ass audio august australia author authority authors auto available average award awards away baby back bad band bank bar base based basic basis battery bay beach beautiful beauty because become bed been before beginning behind being believe below benefits best better between bid big bill bin bit black block blog blood blue board boards body book books born boston both box boy boys brand brands break bring british brown browse browser budget build building built bush business but button buy buying cable calendar call called came camera cameras can canada canadian cancer capacity capital car card cards care career carolina cars cart case cases cash casino catalog category cause cell center central centre century certain change changes channel chapter character charge chat cheap check chicago child children china chinese choice choose christian christmas church cities city civil class classes classic clear click client close clothing club cnet code college color come comes coming command comment comments committee common community companies company compare complete completed computer computers condition consider consumer contact contains content contents continue contract control cool copy copyright core corporate cost costs could council countries country county course courses court cover create created credit cross culture current currently custom customer customers cut daily dance dark data database date dating day days deal deals death debt december decision deep default defined degree delivery design designed desktop detailed details develop developed device did different digital direct directly director directory discount disease display distance district division document documents does dog doing domain done door double down download downloads drive driver drug due during dvd each early earth east easy ebay economic edit edition editor education effect effective effects either electric else email employees end energy engine england english enjoy enough ensure enter entire entry equipment error est estate etc eur europe european even event events ever every everyone evidence example excellent except exchange executive existing expected express external extra eye face fact faculty fair fall family faq far fast fat father favorite fax feature featured features february federal fee feed feedback feel fees feet female few field figure file files film filter final finally finance financial find fine fire first fish fitness five fixed flash floor florida flowers focus follow following food football for force foreign form format forms forum forums forward found four france free french friday friend friendly friends from front full fully fun function functions fund funds furniture further future gallery game games garden gas gay general german germany get gets getting gift gifts girl girls give given glass global gmt god going gold golf good goods google got grade grand graphics great greater green ground group groups growth guest guide guides had hair half hall hand hands happy hard hardware has have having head health heart held help her here high higher hill him his history hit hold holiday home homepage homes hope horse hospital host hosting hot hotel hotels hour hours house housing how however html huge human idea ideas iii image images impact important improve incest include included includes including income increase increased index india indian industry info inn input inside instead institute insurance int interest interface internal internet into involved iraq ireland isbn island islands issue issues italy item items its itself january japan japanese java jersey jewelry job jobs join joined journal july june just keep key keywords kids kind king kingdom kit kitchen know knowledge known lake land language large larger las last late later latest law lead leading learn learning least leave left legal length lesbian less let letter level levels library license life light like likely limited line lines link links linux list listed listing listings lists little live living loan loans local located location locations log login logo london long longer look looking los loss lost lot love low lower lyrics mac machine made magazine mail mailing main major make makes making male man manager manual many map maps march market marketing martin mary master match material materials matter mature max maximum may maybe mean means media medical medicine medium meet meeting member members memory men menu message messages metal method methods mexico microsoft middle might miles military million min mind mini minimum minutes mission mobile mode model models modern modified monday money month months more morning mortgage most mother mountain move movie movies moving msn much multi multiple music must name names national natural nature near necessary need needed needs network networks never new news next nice night nokia non none normal north northern not note notes nothing notice november now nude number numbers object october off offer offered offers office officer official often ohio oil old once one online only open operating operation opinion option options order orders original other others otherwise our out outdoor output outside over overall overview own owner owners pacific pack package page pages paid panel paper papers parents paris park part parties partner partners parts party pass password past patients pay payment paypal people per percent perfect period person personal phone phones photo photos physical pics picture pictures place places plan planning plans plant play player players playing please plus point points poker police policies policy political politics pool pop popular porn port position positive possible post posted posts potential power powered practice pre present president press pressure pretty prev previous price prices primary print printer prior privacy private pro probably problem problems process product products profile program programme programs project projects property proposed protein provide provided provides providing public published publisher purchase purpose purposes pussy put quality question questions quick quite quote quotes race radio range rape rate rated rates rather rating ratings read reader reading ready real really reason receive received recent recently record records red reference regarding region regional register regular related relations release released releases remember remote remove rent rental rentals repair reply report reported reports republic request require required requires research reserved resource resources response rest result results retail return returns review reviews right rights ring risk river road rock role room rooms round rss rule rules run running safe safety said sale sales same sample san saturday save saw say says schedule school schools science score screen sea search searches season second section sector secure security see seems seen select selected selection self sell seller sellers send senior sense sent september series server service services session set sets several sex sexy shall share she ship shipping ships shoes shop shopping short should show shown shows side sign silver similar simple simply since single site sites six size skills skin small social society software solution solutions some someone something son song songs sony soon sort sound source sources south southern space spain special specific speed sponsored sport sports spring staff stage standard standards star stars start started starting state statement states station status stay steel step still stock stop storage store stores stories story strategy street string strong structure student students studies studio study stuff style subject subjects submit submitted subscribe success such summary summer sunday super supplies supply support sure surface survey system systems table take taken takes taking talk target tax teachers teaching team tech technical teen teens tel telephone tell term terms test testing texas text than thank thanks that the their them then theory there therefore these they thing things think third this those though thought thread three through thursday thus tickets time times tips title today together told too took tool tools top topic topics total tour town toys track trade traffic training transfer travel treatment tree trial true trust try trying tuesday turn two type types under union unique unit united units unless until update updated updates upon usb use used useful user users uses using usr usually vacation valid valley value values van variety various vehicle version very via video videos view views virginia virtual visit visual voice volume vote wall want wanted war warning was watch water way ways weather web website wedding wednesday week weeks weight welcome well went were west western what when where whether which while white who whole why wide will win window windows wine winter wireless wish with within without woman women wood word words work working works world worldwide would write writing written wrong wrote yahoo year years yellow yes yet york you young your yourself youth zip`.split(' '));
  const DAYS = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
  // words people run together: "whoisfree", "freenow", "tomorrowat"
  const GLUE = new Set('who whos is are am i free busy now today tomorrow at after before lunch when what my next period class in the everyone anyone right and me on for we both'.split(' '));
  // slips that spelling distance can't fix, or that need the words around them
  const SLIP = { theam:'theme', thme:'theme', mrng:'morning', mrg:'morning', mrning:'morning', evng:'evening', evg:'evening', aftn:'afternoon', noon:'afternoon', nw:'now', nwo:'now', noe:'now', noww:'now', wo:'who', hwo:'who', woh:'who', whoo:'who', hw:'how', wn:'when', whn:'when', fr:'free', fri:'friday', b4:'before', aftr:'after', nd:'and', nad:'and', adn:'and', wit:'with', bw:'between', btw:'between', btwn:'between', abt:'about', gng:'going', cls:'class', clas:'class', tt:'timetable', pn:'pm', nxt:'next', ny:'my', bsy:'busy', ree:'free', fee:'free', tym:'time', wat:'what', wht:'what', wer:'where', evry:'every', smeone:'someone', sm1:'someone', any1:'anyone', every1:'everyone', no1:'nobody', '2gether':'together', gud:'good', thnx:'thanks', tnx:'thanks', ty:'thanks' };
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], POS = {}; ROWS.forEach((r, y) => [...r].forEach((c, x) => POS[c] = [x + y * .5, y]));
  const close = (a, b) => !!(POS[a] && POS[b]) && Math.abs(POS[a][0] - POS[b][0]) <= 1.1 && Math.abs(POS[a][1] - POS[b][1]) <= 1;

  // how many slips apart: a missed, extra or swapped letter = 1, a neighbouring key = 0.8, a doubled letter = 0.7
  function dist(a, b){
    const n = a.length, m = b.length; if (Math.abs(n - m) > 3) return 9;
    const d = Array.from({ length: n + 1 }, (_, i) => { const r = new Array(m + 1).fill(0); r[0] = i; return r; }); for (let j = 1; j <= m; j++) d[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++){
      d[i][j] = Math.min(d[i-1][j] + (i > 1 && a[i-1] === a[i-2] ? .7 : 1), d[i][j-1] + (j > 1 && b[j-1] === b[j-2] ? .7 : 1), d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : close(a[i-1], b[j-1]) ? .8 : 1));
      if (i > 1 && j > 1 && a[i-1] === b[j-2] && a[i-2] === b[j-1]) d[i][j] = Math.min(d[i][j], d[i-2][j-2] + .8);
    }
    return d[n][m];
  }
  // how far off a word may be, by length: short words must be nearly right
  const allow = (a, b) => { const l = Math.max(a.length, b.length); return l <= 3 ? 1 : l <= 5 ? 1.3 : l <= 7 ? 2 : 3; };
  const cost = (w, k) => { const c = dist(w, k); return c > allow(w, k) ? 99 : c + (w[0] === k[0] ? 0 : .35) + (w[w.length - 1] === k[k.length - 1] ? 0 : .1); };

  function unglue(w){
    if (w.length < 5) return null;
    const go = (s, n) => { if (!s) return []; if (n > 4) return null; for (let k = Math.min(s.length, 8); k >= 1; k--){ const p = s.slice(0, k); if (GLUE.has(p)){ const r = go(s.slice(k), n + 1); if (r) return [p, ...r]; } } return null; };
    const r = go(w, 0); return r && r.length > 1 && r.some(x => /^(free|busy|now|today|tomorrow|who|whos|when)$/.test(x)) ? r : null;
  }

  function fix(s, o){
    const vocab = o.vocab, names = [...new Set(o.names)].filter(x => x.length > 1), own = new Set(names), fixed = [], unread = []; let days = null;
    const known = (w) => vocab.has(w) || RANK.has(w) || own.has(w) || /^[\d:]+$/.test(w) || /[^a-z0-9:]/.test(w) || /^(am|pm|oclock|jd|hi+|hey+)$/.test(w);
    // "at2pm" → "at 2 pm", "2 p m" → "2 pm"
    s = s.replace(/\b(at|after|before|till|until|by|from|free|to|on|period)(\d{1,2}(?::\d\d)?)(am|pm)?\b/g, '$1 $2 $3').replace(/\b([ap]) m\b/g, '$1m').replace(/\s+/g, ' ').trim();
    let w = s.split(' ');
    // "to morrow", "after noon", "time tabel"
    for (let i = 0; i + 1 < w.length; i++){ const j = w[i] + w[i + 1]; if (j.length >= 6 && RANK.has(j) && !own.has(w[i]) && !own.has(w[i + 1]) && !(w[i] === 'some' || w[i] === 'any' && w[i + 1] === 'one')){ w.splice(i, 2, j); } else if (w[i] === 'time' && w[i + 1] !== 'table' && !own.has(w[i + 1]) && dist(w[i + 1], 'table') <= 1.3) w.splice(i, 2, 'timetable'); }
    const all = ' ' + w.join(' ') + ' ', state = / (free|busy|available|class|classes|timetable|schedule|cancelled) /.test(all), ask = /^ (who|is|are|when|anyone|everyone|how many|which) /.test(all);
    const out = [];
    w.forEach((x, i) => {
      const prev = out.length ? out[out.length - 1].split(' ').pop() : '', next = w[i + 1] || '';
      const put = (to, quiet) => { if (to !== x && !quiet) fixed.push([x, to]); out.push(to); };
      // real words that are clearly a slip here
      if (!own.has(x)){
        if (!state && ask && /^(tree|three|flee|fee|freed|fried|fred|frees|feel|fire|frew|flew|fry|freeze)$/.test(x)) return put('free');
        if (!state && ask && /^(buy|but|bus|bust|bury|bisy|guys)$/.test(x) && (/^(is|are|all|not)$/.test(prev) || own.has(prev))) return put('busy');
        if (/^(an|ans|ad)$/.test(x) && (/^\d/.test(prev) || own.has(prev)) ) return put('and', true);
        if (/^(ad|dd|aad)$/.test(x) && /^(to|i|can)$/.test(prev)) return put('add');
        if (/^(est|st|se|et|sest|sett|aet|det|sey|ser|srt|wet|seet)$/.test(x) && /^up\b/.test(next)) return put('set');
        if (/^(new|no|know|mow|wow|how|nor|not)$/.test(x) && /^(free|right|busy)$/.test(prev) && i === w.length - 1) return put('now');
        if (/^(launch|lunge|lung|lunches)$/.test(x) && /^(after|before|at|for|during|around)$/.test(prev)) return put('lunch');
        if (/^(weak|wee)$/.test(x) && /^(this|the|next|whole)$/.test(prev)) return put('week');
        if (/^(grope|grouo|croup)$/.test(x)) return put('group');
        if (x === 'form' && /^(\d|the|monday|class)/.test(next)) return put('from');
        if (/^(we|he|hen|wen|wan|then|whet)$/.test(x) && i === 0 && /^(is|am)$/.test(next) && state) return put(/^(free|busy)$/.test(w[i + 2] || '') ? 'who' : 'when');
        if (/^(tow|too)$/.test(x) && /^(at|after|before)$/.test(prev)) return put('2');
        if (/^(glass|lass|clash)$/.test(x) && /^(my|in|next|extra|the)$/.test(prev)) return put('class');
      }
      if (known(x) && !(x in SLIP)) return out.push(x);
      if (own.has(x)) return out.push(x);
      if (x in SLIP) return put(SLIP[x], x.length < 3);
      const g = unglue(x); if (g) return put(g.join(' ').replace(/\bwhos\b/, 'who is'));
      if (x.length < 2) return out.push(x);
      const K = x.length < 3 ? [] : KEYS.map(k => [k, cost(x, k) + RANK.get(k) * .002]).filter(c => c[1] < 50).sort((a, b) => a[1] - b[1]);
      const N = names.filter(n => n.length > 2).map(n => [n, x.length > 3 && n.startsWith(x) ? .5 : (x.length < 3 && n.length > 4) ? 99 : cost(x, n)]).filter(c => c[1] < 50 && c[1] <= (Math.min(x.length, c[0].length) <= 5 ? 1.45 : 2.2)).sort((a, b) => a[1] - b[1]);
      // a name fits better, or fits as well right where a name belongs: "is lokii free", "with wnda"
      const nameSpot = /^(is|are|when|about|with|and|plan|does|see|meet|show|will)$/.test(prev) || /^(free|busy|and|timetable)$/.test(next);
      if (N.length && (!K.length || N[0][1] < K[0][1] - .3 || (nameSpot && N[0][1] <= K[0][1] + .3))){
        if (N.length > 1 && N[1][1] - N[0][1] < .15) return out.push(x);         // two names fit: ask-brain asks which one
        return put(N[0][0]);
      }
      if (COMMON.has(x)) return out.push(x);
      if (K.length){
        // who / when / where / what / how look alike: let the next words decide
        if (/^(who|when|where|what|how|which)$/.test(K[0][0])){
          const near = K.filter(c => c[1] - K[0][1] < .6).map(c => c[0]).filter(k => /^(who|when|where|what|how)$/.test(k)), rest = w.slice(i + 1).join(' ');
          const want = /^(do|to|can|many)\b/.test(rest) ? 'how' : /^(is|are|am|will|can) (?!(free|busy|all|not|there|available|in)\b)\S+.* ?(free|both|together)/.test(rest) || /^(am|are) i\b/.test(rest) ? 'when' : /^((is|are|all) )*(free|busy|available|in)\b/.test(rest) ? 'who' : null;
          if (want && (near.includes(want) || cost(x, want) < 50)) return put(want);
        }
        const d = K.filter(c => DAYS.includes(c[0]) && c[1] - K[0][1] < .25).map(c => c[0]);
        if (d.length > 1 && DAYS.includes(K[0][0])) days = d;                    // "tursday": Tuesday or Thursday?
        return put(K[0][0]);
      }
      unread.push(x); out.push(x);
    });
    return { s: out.join(' '), fixed, unread, days };
  }
  root.FBSpell = { fix, dist, COMMON };
  if (typeof module !== 'undefined') module.exports = root.FBSpell;
})(typeof window !== 'undefined' ? window : globalThis);
