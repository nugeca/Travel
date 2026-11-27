const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const KEY='travelmate_db_v5';
const ADMIN_EMAIL='nugeca@proton.me';
let db={users:{},session:null,promos:{},audit:[]};
let activeTab='flights',pending=null,promoDisc=0,promoCode='',authMode='login',afterAuth=null,toastTimer;
let sortFlights='asc',sortHotels='asc',sortTours='asc';

try{const r=localStorage.getItem(KEY);if(r)db=JSON.parse(r)}catch(e){}
if(!db||typeof db!=='object'||!db.users)db={users:{},session:null,promos:{},audit:[]};
if(!db.promos)db.promos={};if(!Array.isArray(db.audit))db.audit=[];
Object.values(db.users).forEach(u=>{
  if(!Array.isArray(u.used))u.used=[];
  if(!Array.isArray(u.tx))u.tx=[];
  if(!Array.isArray(u.bookings))u.bookings=[];
  if(!Array.isArray(u.favorites))u.favorites=[];
  if(!u.created)u.created=Date.now();
  if(u.banned===undefined)u.banned=false;
  if(!Array.isArray(u.savedPromos))u.savedPromos=[];
});
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}};
const user=()=>db.session?db.users[db.session]||null:null;
const isAdmin=()=>{const u=user();return u&&u.email===ADMIN_EMAIL&&!u.banned};
const money=n=>Math.round(n).toLocaleString('ru-RU')+' ₽';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash=s=>{let h=5381;for(const c of s)h=((h<<5)+h+c.charCodeAt(0))>>>0;return h.toString(36)};
const fmtDate=d=>{const x=new Date(d);return isNaN(x)?'—':x.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})};
const fmtDateShort=d=>{const x=new Date(d);return isNaN(x)?'—':x.toLocaleDateString('ru-RU')};
const val=(id,def)=>($('#'+id)&&$('#'+id).value)||def;
const rnd=a=>a[Math.floor(Math.random()*a.length)];
const buyPromosDefault={SALE15:{pct:.15},TRAVEL5:{pct:.05}};
const topPromosDefault={BONUS10:{pct:.1},WELCOME500:{fix:500}};
const getBuyPromos=()=>({...buyPromosDefault,...(db.promos.buy||{})});
const getTopPromos=()=>({...topPromosDefault,...(db.promos.topup||{})});

function audit(action,details){if(!isAdmin())return;db.audit.unshift({action,details,at:Date.now(),by:user().email});if(db.audit.length>200)db.audit.length=200;save();}
function toast(m){const el=$('#toast');el.textContent=m;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}

function go(page){
  if(page==='wallet'&&!user()){toast('Войдите, чтобы открыть кошелёк.');openAuth('login');return}
  if(page==='admin'&&!isAdmin()){toast('Доступ только для администратора.');return}
  $$('.page').forEach(p=>p.classList.toggle('active',p.id==='page-'+page));
  $$('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  window.scrollTo({top:0,behavior:'smooth'});
  if(page==='bookings')renderBookings();
  if(page==='favorites')renderFavorites();
  if(page==='wallet')renderWallet();
  if(page==='profile')renderProfile();
  if(page==='flights')renderFlights();
  if(page==='hotels')renderHotels();
  if(page==='tours')renderTours();
  if(page==='admin')renderAdmin();
}
$$('.nav-item').forEach(b=>b.addEventListener('click',()=>go(b.dataset.page)));
$$('.tab').forEach(b=>b.addEventListener('click',()=>{$$('.tab').forEach(t=>t.classList.toggle('active',t===b));activeTab=b.dataset.tab;liveUpdate()}));
$('#themeToggle').addEventListener('click',()=>{document.body.classList.toggle('light');$('#themeToggle span').textContent=document.body.classList.contains('light')?'Включить тёмную тему':'Переключить тему'});
$('#notifications').addEventListener('click',()=>toast('Пока новых уведомлений нет.'));
$$('.dialog-close').forEach(b=>{b.type='button';b.addEventListener('click',()=>b.closest('dialog').close())});
document.addEventListener('error',e=>{if(e.target&&e.target.tagName==='IMG'){e.target.src='https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=600&q=70'}},true);

document.addEventListener('click',e=>{
  const b=e.target.closest('.primary');if(!b)return;
  const r=document.createElement('span');r.className='ripple';
  const rect=b.getBoundingClientRect();
  r.style.left=(e.clientX-rect.left)+'px';r.style.top=(e.clientY-rect.top)+'px';
  r.style.width=r.style.height='10px';b.appendChild(r);setTimeout(()=>r.remove(),600);
});

const hero=$('#hero');
if(hero)hero.addEventListener('mousemove',e=>{
  const rect=hero.getBoundingClientRect();
  hero.style.setProperty('--mx',((e.clientX-rect.left)/rect.width*100)+'%');
  hero.style.setProperty('--my',((e.clientY-rect.top)/rect.height*100)+'%');
});
$$('.tilt').forEach(el=>{
  el.addEventListener('mousemove',e=>{
    const rect=el.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width-.5,y=(e.clientY-rect.top)/rect.height-.5;
    el.style.transform=`perspective(800px) rotateY(${x*6}deg) rotateX(${-y*6}deg) translateY(-3px)`;
  });
  el.addEventListener('mouseleave',()=>{el.style.transform=''});
});

/* ---------- Accounts ---------- */
function setMode(m){
  authMode=m;
  $$('.seg-btn').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
  $('#nameWrap').classList.toggle('hidden',m!=='register');
  $('#authName').required=m==='register';
  $('#authTitle').textContent=m==='login'?'Вход':'Создать аккаунт';
  $('#authSubmit').textContent=m==='login'?'Войти':'Зарегистрироваться и получить 3 000 ₽';
  $('#authHint').textContent=m==='login'?'Нет аккаунта? Откройте вкладку «Регистрация».':'Подарок 3 000 ₽ на демо-баланс.';
}
function openAuth(m,cb){if(user()){go('profile');return}afterAuth=cb||null;setMode(m||'login');$('#authForm').reset();if(!$('#authDialog').open)$('#authDialog').showModal();}
$$('.seg-btn').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
$('#openAuth').addEventListener('click',()=>openAuth());
$('#profileAuth').addEventListener('click',()=>openAuth());
$('#balanceChip').addEventListener('click',()=>go('wallet'));
$('#profileLogout').addEventListener('click',()=>{db.session=null;save();refreshUI();go('home');toast('Вы вышли из аккаунта.')});

$('#authForm').addEventListener('submit',e=>{
  e.preventDefault();
  const email=$('#authEmail').value.trim().toLowerCase(),pass=$('#authPass').value,name=$('#authName').value.trim();
  if(authMode==='register'){
    if(db.users[email]){toast('Такой аккаунт уже есть.');return}
    const isAdminReg=email===ADMIN_EMAIL;
    db.users[email]={name:name||email.split('@')[0],email,pass:hash(pass+':'+email),balance:isAdminReg?100000:3000,bookings:[],favorites:[],tx:[{t:isAdminReg?'Бонус администратора':'Бонус за регистрацию',a:isAdminReg?100000:3000,d:Date.now()}],used:[],created:Date.now(),banned:false,savedPromos:[]};
  }else{
    const u=db.users[email];
    if(!u||u.pass!==hash(pass+':'+email)){toast('Неверная почта или пароль.');return}
    if(u.banned){toast('Аккаунт заблокирован администратором.');return}
  }
  db.session=email;save();$('#authDialog').close();refreshUI();
  toast(authMode==='register'?'Аккаунт создан!':'С возвращением, '+user().name+'!');
  const cb=afterAuth;afterAuth=null;
  if(cb)cb();else go(email===ADMIN_EMAIL?'admin':'profile');
});

function refreshUI(){
  const u=user(),admin=isAdmin();
  $('#profileLabel').textContent=u?u.name.split(' ')[0]:'Войти';
  $('#openAuth .avatar').textContent=u?u.name.charAt(0).toUpperCase():'М';
  const chip=$('#balanceChip');chip.classList.toggle('hidden',!u);chip.textContent=u?'◈ '+money(u.balance):'';
  $$('[data-favorite]').forEach(b=>{const s=!!u&&u.favorites.includes(b.dataset.favorite);b.classList.toggle('saved',s);b.textContent=s?'♥':'♡'});
  $$('.admin-only').forEach(el=>el.classList.toggle('hidden',!admin));
  renderProfile();
  if(admin&&$('#page-admin').classList.contains('active'))renderAdmin();
}
function renderProfile(){
  const u=user();
  $('#profileName').textContent=u?u.name:'Гость';
  $('#profileEmail').textContent=u?u.email:'Войди или создай аккаунт, чтобы сохранять поездки.';
  $('#profileAvatar').textContent=u?u.name.charAt(0).toUpperCase():'М';
  $('#profileAuth').classList.toggle('hidden',!!u);
  $('#profileLogout').classList.toggle('hidden',!u);
  const st=$('#profileStats');st.classList.toggle('hidden',!u);
  if(u)st.innerHTML=`<span>Баланс: ${money(u.balance)}</span><span>Заказов: ${u.bookings.length}</span><span>Избранное: ${u.favorites.length}</span><span>Промо: ${u.savedPromos?.length||0}</span>${isAdmin()?'<span style="color:#ffd479">⚙ Админ</span>':''}`;
}

/* ---------- DATA: много вариантов с фото ---------- */
const imgU=(id,w=700)=>`https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

// 12 рейсов
const flights=[
  {air:'Аэрофлот',code:'SU-520',desc:'Прямой · 5 ч 20 мин · Эконом',price:24990,stops:0,cls:'Эконом',img:'photo-1436491865332-7a61a109cc05'},
  {air:'Emirates',code:'EK-132',desc:'Прямой · 5 ч 10 мин · Бизнес',price:68900,stops:0,cls:'Бизнес',img:'photo-1569154941061-e231b4725ef1'},
  {air:'Turkish Airlines',code:'TK-414',desc:'1 пересадка · 7 ч 45 мин · Эконом',price:19490,stops:1,cls:'Эконом',img:'photo-1540339832862-474599807836'},
  {air:'Flydubai',code:'FZ-988',desc:'Прямой · 5 ч 30 мин · Эконом',price:21990,stops:0,cls:'Эконом',img:'photo-1556388158-158ea5ccacbd'},
  {air:'Qatar Airways',code:'QR-266',desc:'1 пересадка · 8 ч 20 мин · Бизнес',price:78900,stops:1,cls:'Бизнес',img:'photo-1517479149777-5f3b1511d5ad'},
  {air:'S7 Airlines',code:'S7-204',desc:'Прямой · 5 ч 15 мин · Эконом',price:22990,stops:0,cls:'Эконом',img:'photo-1502920917128-1aa500764cbd'},
  {air:'Lufthansa',code:'LH-712',desc:'2 пересадки · 9 ч 10 мин · Эконом',price:15990,stops:2,cls:'Эконом',img:'photo-1517999349371-c43520457b23'},
  {air:'Air France',code:'AF-1045',desc:'1 пересадка · 8 ч 00 мин · Бизнес',price:74900,stops:1,cls:'Бизнес',img:'photo-1521727857535-28d2047314ac'},
  {air:'Etihad',code:'EY-88',desc:'Прямой · 5 ч 25 мин · Эконом',price:23990,stops:0,cls:'Эконом',img:'photo-1531642765602-5cae8bbbf285'},
  {air:'Pegasus',code:'PC-387',desc:'1 пересадка · 7 ч 55 мин · Эконом',price:17990,stops:1,cls:'Эконом',img:'photo-1436491865332-7a61a109cc05'},
  {air:'British Airways',code:'BA-234',desc:'Прямой · 5 ч 40 мин · Первый',price:129900,stops:0,cls:'Первый',img:'photo-1569629743817-70d8db6c323b'},
  {air:'Uzbekistan Airways',code:'HY-601',desc:'2 пересадки · 10 ч 20 мин · Эконом',price:13490,stops:2,cls:'Эконом',img:'photo-1540339832862-474599807836'},
];

// 18 отелей — у каждого 3 фото
const hotels=[
  {name:'Grand Horizon Hotel',loc:'Санторини · Греция',stars:5,price:14990,tags:['Вид на море','Завтрак','Спа'],imgs:['photo-1571896349842-33c89424de2d','photo-1571003123894-1f0594d2b5d9','photo-1540541338287-41700207dee6']},
  {name:'Azure Bay Resort',loc:'Санторини · Греция',stars:4,price:18500,tags:['Вид на море','Завтрак включён'],imgs:['photo-1570077188670-e3a8d69ac5ff','photo-1590490360182-c33d57733427','photo-1611892440504-42a792e24d32']},
  {name:'The Palm Residence',loc:'Дубай · ОАЭ',stars:5,price:22300,tags:['Бассейн','Пляж'],imgs:['photo-1566073771259-6a8506099945','photo-1582719508461-905c673771fd','photo-1578683010236-d716f9a3f461']},
  {name:'Sky Garden Suites',loc:'Дубай · ОАЭ',stars:4,price:17400,tags:['Панорамный вид','Спа'],imgs:['photo-1520250497591-112f2f40a3f4','photo-1618773928121-c32242e63f39','photo-1631049307264-da0ec9d70304']},
  {name:'Crystal Bay Hotel',loc:'Бали · Индонезия',stars:5,price:26900,tags:['Всё включено','Пляж'],imgs:['photo-1551882547-ff40c63fe5fa','photo-1584132967334-10e028bd69f7','photo-1540541338287-41700207dee6']},
  {name:'Jungle Retreat Bali',loc:'Бали · Индонезия',stars:4,price:12900,tags:['Виллы','Бассейн'],imgs:['photo-1540541338287-41700207dee6','photo-1571003123894-1f0594d2b5d9','photo-1542314831-068cd1dbfeeb']},
  {name:'Tokyo Tower View',loc:'Токио · Япония',stars:5,price:19900,tags:['Центр','Завтрак'],imgs:['photo-1566073771259-6a8506099945','photo-1590490360182-c33d57733427','photo-1618773928121-c32242e63f39']},
  {name:'Sakura Boutique Hotel',loc:'Токио · Япония',stars:3,price:8900,tags:['Бюджет','Центр'],imgs:['photo-1631049307264-da0ec9d70304','photo-1520250497591-112f2f40a3f4','photo-1551882547-ff40c63fe5fa']},
  {name:'Parisian Charm',loc:'Париж · Франция',stars:4,price:15900,tags:['Эйфелева башня','Завтрак'],imgs:['photo-1611892440504-42a792e24d32','photo-1564501049412-61c2a3083791','photo-1582719508461-905c673771fd']},
  {name:'Le Marais Loft',loc:'Париж · Франция',stars:3,price:11200,tags:['Апартаменты','Центр'],imgs:['photo-1564501049412-61c2a3083791','photo-1578683010236-d716f9a3f461','photo-1571003123894-1f0594d2b5d9']},
  {name:'Rome Colosseum Suites',loc:'Рим · Италия',stars:4,price:13900,tags:['Рядом с Колизеем','Завтрак'],imgs:['photo-1552832230-c0197dd311b5','photo-1520250497591-112f2f40a3f4','photo-1540541338287-41700207dee6']},
  {name:'Maldives Bungalow',loc:'Мальдивы',stars:5,price:78900,tags:['Бунгало','Всё включено'],imgs:['photo-1514282401047-d79a71a590e8','photo-1573843981267-be1999ff37cd','photo-1540541338287-41700207dee6']},
  {name:'Istanbul Bosphorus',loc:'Стамбул · Турция',stars:4,price:9900,tags:['Вид на Босфор','Спа'],imgs:['photo-1524231757912-21f4fe3a7200','photo-1618773928121-c32242e63f39','photo-1571896349842-33c89424de2d']},
  {name:'Barcelona Beach Hotel',loc:'Барселона · Испания',stars:4,price:13400,tags:['Пляж','Бассейн'],imgs:['photo-1566073771259-6a8506099945','photo-1590490360182-c33d57733427','photo-1551882547-ff40c63fe5fa']},
  {name:'New York Skyline',loc:'Нью-Йорк · США',stars:5,price:24900,tags:['Манхэттен','Панорама'],imgs:['photo-1564501049412-61c2a3083791','photo-1611892440504-42a792e24d32','photo-1520250497591-112f2f40a3f4']},
  {name:'Prague Old Town',loc:'Прага · Чехия',stars:3,price:7900,tags:['Старый город','Завтрак'],imgs:['photo-1578683010236-d716f9a3f461','photo-1631049307264-da0ec9d70304','photo-1571003123894-1f0594d2b5d9']},
  {name:'Santorini Cliff Villas',loc:'Санторини · Греция',stars:5,price:32900,tags:['Виллы','Вид на море'],imgs:['photo-1571003123894-1f0594d2b5d9','photo-1571896349842-33c89424de2d','photo-1540541338287-41700207dee6']},
  {name:'Amsterdam Canals',loc:'Амстердам · Нидерланды',stars:4,price:12300,tags:['Каналы','Центр'],imgs:['photo-1551882547-ff40c63fe5fa','photo-1582719508461-905c673771fd','photo-1618773928121-c32242e63f39']},
];

// 18 туров
const tours=[
  {name:'Романтика Парижа',loc:'Париж · Франция',nights:5,price:39990,desc:'Завтраки · 2 экскурсии',imgs:['photo-1502602898657-3e91760cbb34','photo-1499856871958-5b9627545d1a','photo-1431274172761-fca41d930114']},
  {name:'Дубай Всё Включено',loc:'Дубай · ОАЭ',nights:7,price:64990,desc:'5★ · Аквапарк',imgs:['photo-1512453979798-5ea266f8880c','photo-1518684079-3c830dcef090','photo-1546412414-e1885259563a']},
  {name:'Бали Ретрит',loc:'Бали · Индонезия',nights:10,price:89990,desc:'Вилла · Спа',imgs:['photo-1537996194471-e657df975ab4','photo-1518548419970-58e3b4079ab2','photo-1544644181-1484b3fdfc62']},
  {name:'Токио Экспресс',loc:'Токио · Япония',nights:6,price:79990,desc:'4★ · JR Pass',imgs:['photo-1540959733332-eab4deabeeaf','photo-1526481280693-3bfa7568e0f3','photo-1554797589-7241bb691973']},
  {name:'Рим и Ватикан',loc:'Рим · Италия',nights:4,price:34990,desc:'Экскурсии',imgs:['photo-1552832230-c0197dd311b5','photo-1525874684015-58379d421a52','photo-1515542622106-78bda8ba0e5b']},
  {name:'Мальдивы Luxury',loc:'Мальдивы',nights:8,price:189990,desc:'Бунгало · All Inclusive',imgs:['photo-1514282401047-d79a71a590e8','photo-1573843981267-be1999ff37cd','photo-1540202404-a2f29016b523']},
  {name:'Барселона и Гауди',loc:'Барселона · Испания',nights:5,price:55990,desc:'4★ · Экскурсии',imgs:['photo-1583422409516-2895a77efded','photo-1562883676-8c7feb83f09b','photo-1539037116277-4db20889f2d4']},
  {name:'Стамбул Классик',loc:'Стамбул · Турция',nights:5,price:29990,desc:'Завтраки · Гид',imgs:['photo-1524231757912-21f4fe3a7200','photo-1541432901042-2d8bd64b4a9b','photo-1527838832700-5059252407fa']},
  {name:'Прага Сказка',loc:'Прага · Чехия',nights:4,price:22990,desc:'Завтраки · Пивной тур',imgs:['photo-1541849546-216549ae216d','photo-1519677100203-a0e668c92439','photo-1564514040772-3e3a7e0f1a3f']},
  {name:'Нью-Йорк Мечта',loc:'Нью-Йорк · США',nights:7,price:119990,desc:'5★ · Манхэттен',imgs:['photo-1496442226666-8d4d0e62e6e9','photo-1518391846015-55a9cc003b25','photo-1485871981521-5b1fd3805eee']},
  {name:'Амстердам Тюльпаны',loc:'Амстердам · Нидерланды',nights:4,price:34990,desc:'4★ · Каналы',imgs:['photo-1534351590666-13e3e96b5017','photo-1584003563280-2c78ce9e8e63','photo-1459679749680-18eb1eb37418']},
  {name:'Санторини Рассвет',loc:'Санторини · Греция',nights:6,price:72990,desc:'5★ · Вид на море',imgs:['photo-1570077188670-e3a8d69ac5ff','photo-1613395877344-13d4a8e0d49e','photo-1571003123894-1f0594d2b5d9']},
  {name:'Египет Пирамиды',loc:'Хургада · Египет',nights:7,price:44990,desc:'5★ · All Inclusive',imgs:['photo-1503177119275-0aa32b3a9368','photo-1539768942893-daf53e448371','photo-1568322445389-f64ac2515020']},
  {name:'Таиланд Пхукет',loc:'Пхукет · Таиланд',nights:9,price:69990,desc:'5★ · Пляж',imgs:['photo-1552465011-b4e21bf6e79a','photo-1528181304800-259b08848526','photo-1506665531195-3566af2b4dfa']},
  {name:'Вена Империя',loc:'Вена · Австрия',nights:4,price:32990,desc:'4★ · Концерт',imgs:['photo-1516550893923-42d28e5677af','photo-1573599852326-2d4da0bbe613','photo-1609856878074-2c5e0f9c9cbb']},
  {name:'Лондон Классика',loc:'Лондон · Великобритания',nights:6,price:84990,desc:'4★ · Биг-Бен',imgs:['photo-1513635269975-59663e0ac1ad','photo-1533929736458-ca588d08c8be','photo-1486299267070-83823f5448dd']},
  {name:'Марокко Сказка',loc:'Марракеш · Марокко',nights:6,price:48990,desc:'Рияды · Пустыня',imgs:['photo-1489493585363-d69421e0edd3','photo-1539020140153-e479b8c22e70','photo-1597212720158-3b5b13e7c4f7']},
  {name:'Грузия Винная',loc:'Тбилиси · Грузия',nights:5,price:27990,desc:'Винные туры',imgs:['photo-1565008576549-57569a49371d','photo-1518684079-3c830dcef090','photo-1543857778-c4a1a569e7ba']},
];

const route=()=>[val('flightFrom','Москва').trim()||'Москва',val('flightTo','Дубай').trim()||'Дубай'];

function priceWithCity(base,city){
  let h=0;for(const c of (city||''))h=(h*31+c.charCodeAt(0))>>>0;
  return Math.round(base*(0.85+(h%30)/100));
}

/* ---------- Galleries ---------- */
const galleryState=new WeakMap();
function gallery(imgs,key){
  const id='g'+Math.random().toString(36).slice(2,8);
  galleryState.set(id,{imgs,i:0});
  return `<div class="gallery" data-gallery="${id}" data-imgs='${esc(JSON.stringify(imgs))}'><img src="${imgU(imgs[0])}" alt=""><button class="gallery-nav prev" data-gnav="-1">‹</button><button class="gallery-nav next" data-gnav="1">›</button><div class="gallery-dots">${imgs.map((_,i)=>`<span data-gdot="${i}" class="${i===0?'active':''}"></span>`).join('')}</div></div>`;
}
document.addEventListener('click',e=>{
  const nav=e.target.closest('[data-gnav]');
  if(nav){
    const g=nav.closest('.gallery');if(!g)return;
    const st=galleryState.get(g.dataset.gallery);if(!st)return;
    st.i=(st.i+(+nav.dataset.gnav)+st.imgs.length)%st.imgs.length;
    const img=g.querySelector('img');img.style.opacity=0;
    setTimeout(()=>{img.src=imgU(st.imgs[st.i]);img.style.opacity=1},150);
    g.querySelectorAll('[data-gdot]').forEach((d,i)=>d.classList.toggle('active',i===st.i));
    return;
  }
  const dot=e.target.closest('[data-gdot]');
  if(dot){
    const g=dot.closest('.gallery');if(!g)return;
    const st=galleryState.get(g.dataset.gallery);if(!st)return;
    st.i=+dot.dataset.gdot;
    g.querySelector('img').src=imgU(st.imgs[st.i]);
    g.querySelectorAll('[data-gdot]').forEach((d,i)=>d.classList.toggle('active',i===st.i));
  }
});

/* ---------- Render lists ---------- */
function skeletonList(n=3){
  return Array.from({length:n},()=>`<div class="skeleton-card"><div class="skeleton"></div><div class="skeleton-lines"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div></div>`).join('');
}

function renderFlights(){
  const [f,t]=route();
  const el=$('#flightResults');
  el.innerHTML=skeletonList(3);
  setTimeout(()=>{
    let list=flights.map((x,i)=>({...x,_i:i,computed:priceWithCity(x.price,t)}));
    if(sortFlights==='asc')list.sort((a,b)=>a.computed-b.computed);
    else list.sort((a,b)=>b.computed-a.computed);
    el.innerHTML=list.map(x=>`<article class="result-card">
      <img src="${imgU(x.img,400)}" alt="${esc(x.air)}">
      <div class="result-info">
        <h3>${esc(f)} → ${esc(t)} · ${esc(x.air)}</h3>
        <p>${esc(x.code)} · ${esc(x.desc)}</p>
        <div class="result-tags">
          <span class="tag">${x.stops===0?'Прямой':x.stops+' пересадка'}</span>
          <span class="tag alt">${esc(x.cls)}</span>
          ${x.computed<20000?'<span class="tag gold">Выгодно</span>':''}
        </div>
      </div>
      <div class="price">${money(x.computed)}</div>
      <button class="primary" data-flight="${x._i}">Выбрать</button>
    </article>`).join('');
    $('#flightCount').textContent=list.length+' рейсов';
  },350);
}

function renderHotels(){
  const city=val('hotelCity','Санторини');
  const el=$('#hotelResults');
  el.innerHTML=skeletonList(3);
  setTimeout(()=>{
    let list=hotels.map((h,i)=>({...h,_i:i,computed:priceWithCity(h.price,city)}));
    if(sortHotels==='asc')list.sort((a,b)=>a.computed-b.computed);
    else if(sortHotels==='desc')list.sort((a,b)=>b.computed-a.computed);
    else list.sort((a,b)=>b.stars-a.stars);
    el.innerHTML=list.map(h=>`<article class="hotel-card">
      ${gallery(h.imgs)}
      <div>
        <div class="stars-row">${'★'.repeat(h.stars)}${'☆'.repeat(5-h.stars)}</div>
        <h3>${esc(h.name)}</h3>
        <p>${esc(city)} · ${esc(h.loc.split('·')[1]||h.loc)}</p>
        <div class="meta">${h.tags.map((t,i)=>`<span class="${i===0?'hot':i===1?'green':''}">${esc(t)}</span>`).join('')}</div>
        <strong>от ${money(h.computed)} / ночь</strong>
        <button class="primary" data-hotel="${h._i}">Забронировать</button>
      </div>
    </article>`).join('');
    $('#hotelCount').textContent=list.length+' отелей';
  },350);
}

function renderTours(){
  const city=val('tourCity','Дубай'),nights=+val('tourNights',7);
  const el=$('#tourResults');
  el.innerHTML=skeletonList(3);
  setTimeout(()=>{
    let list=tours.map((t,i)=>{
      const base=Math.round(priceWithCity(t.price,city)*nights/7);
      return{...t,_i:i,computed:base};
    });
    if(sortTours==='asc')list.sort((a,b)=>a.computed-b.computed);
    else list.sort((a,b)=>b.computed-a.computed);
    el.innerHTML=list.map(t=>`<article class="hotel-card">
      ${gallery(t.imgs)}
      <div>
        <h3>${esc(t.name)}</h3>
        <p>${esc(city)} · ${esc(t.desc)}</p>
        <div class="meta"><span class="hot">${t.nights} ночей</span><span class="green">Всё включено</span></div>
        <strong>${money(t.computed)} за тур</strong>
        <button class="primary" data-tour="${t._i}">Купить тур</button>
      </div>
    </article>`).join('');
    $('#tourCount').textContent=list.length+' туров';
  },350);
}

function liveUpdate(){
  if(activeTab==='flights')renderFlights();
  else if(activeTab==='hotels')renderHotels();
  else if(activeTab==='tours')renderTours();
}
function debounce(fn,ms){let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}}
['origin','destination','travelDate'].forEach(id=>{const el=$('#'+id);if(el)el.addEventListener('input',debounce(liveUpdate,250))});
['flightFrom','flightTo','flightDate'].forEach(id=>{const el=$('#'+id);if(el)el.addEventListener('input',debounce(renderFlights,250))});
['hotelCity','hotelDate','hotelGuests'].forEach(id=>{const el=$('#'+id);if(el)el.addEventListener('input',debounce(renderHotels,250))});
['tourCity','tourDate','tourNights'].forEach(id=>{const el=$('#'+id);if(el)el.addEventListener('input',debounce(renderTours,250))});

/* Sort chips */
document.addEventListener('click',e=>{
  const s=e.target.closest('[data-sort-flights]');
  if(s){$$('[data-sort-flights]').forEach(b=>b.classList.toggle('active',b===s));sortFlights=s.dataset.sortFlights;renderFlights();return}
  const h=e.target.closest('[data-sort-hotels]');
  if(h){$$('[data-sort-hotels]').forEach(b=>b.classList.toggle('active',b===h));sortHotels=h.dataset.sortHotels;renderHotels();return}
  const t=e.target.closest('[data-sort-tours]');
  if(t){$$('[data-sort-tours]').forEach(b=>b.classList.toggle('active',b===t));sortTours=t.dataset.sortTours;renderTours();return}
});

$('#flightResults').addEventListener('click',e=>{
  const b=e.target.closest('[data-flight]');if(!b)return;
  const f=flights[+b.dataset.flight],[from,to]=route();
  startCheckout({type:'flight',title:from+' → '+to+' · '+f.air,sub:f.code+' · '+f.desc,unit:priceWithCity(f.price,to),date:val('flightDate','2026-12-25'),img:f.img});
});
$('#hotelResults').addEventListener('click',e=>{
  const b=e.target.closest('[data-hotel]');if(!b)return;
  const h=hotels[+b.dataset.hotel],city=val('hotelCity','Санторини');
  startCheckout({type:'hotel',title:h.name,sub:city+' · '+h.loc,unit:priceWithCity(h.price,city),date:val('hotelDate','2026-12-25'),img:h.imgs[0]});
});
$('#tourResults').addEventListener('click',e=>{
  const b=e.target.closest('[data-tour]');if(!b)return;
  const t=tours[+b.dataset.tour],city=val('tourCity','Дубай'),nights=+val('tourNights',7);
  startCheckout({type:'tour',title:t.name,sub:city+' · '+t.desc,unit:Math.round(priceWithCity(t.price,city)*nights/7),date:val('tourDate','2026-12-25'),nights,img:t.imgs[0]});
});
$('#flightSearch').addEventListener('click',renderFlights);
$('#hotelSearch').addEventListener('click',renderHotels);
$('#tourSearch').addEventListener('click',renderTours);
$('#searchForm').addEventListener('submit',e=>{
  e.preventDefault();
  const dest=$('#destination').value.trim(),origin=$('#origin').value.trim(),date=$('#travelDate').value;
  $('#searchNotice').classList.remove('hidden');
  $('#searchNotice').textContent=`Показаны демонстрационные предложения: ${origin} → ${dest}.`;
  if(date){$('#flightDate').value=date;$('#hotelDate').value=date;$('#tourDate').value=date}
  if(activeTab==='hotels')$('#hotelCity').value=dest;
  else if(activeTab==='tours')$('#tourCity').value=dest;
  else{$('#flightFrom').value=origin;$('#flightTo').value=dest}
  go(activeTab==='hotels'?'hotels':activeTab==='tours'?'tours':'flights');
});
function pickDestination(v){$('#destination').value=v;$('#flightTo').value=v;$('#hotelCity').value=v;$('#tourCity').value=v;go('flights')}
$('#globalSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){const v=e.target.value.trim();if(v)pickDestination(v)}});
$$('[data-destination]').forEach(b=>b.addEventListener('click',()=>pickDestination(b.dataset.destination)));
$$('.buy-flight').forEach(b=>b.addEventListener('click',()=>startCheckout({type:'flight',title:'Москва → Дубай · Аэрофлот',sub:'SU-520 · Прямой',unit:24990,date:val('flightDate','2026-12-25'),img:'photo-1436491865332-7a61a109cc05'})));
$$('.book-hotel').forEach(b=>b.addEventListener('click',()=>startCheckout({type:'hotel',title:'Grand Horizon Hotel',sub:'Санторини · Греция',unit:14990,date:val('hotelDate','2026-12-25'),img:'photo-1571896349842-33c89424de2d'})));

/* ---------- HOME PROMO ---------- */
$('#homePromoApply').addEventListener('click',()=>{
  const code=$('#homePromo').value.trim().toUpperCase();
  const st=$('#homePromoStatus');
  if(!code){st.textContent='Введите код.';st.className='promo-status err';return}
  const buy=getBuyPromos(),top=getTopPromos();
  if(buy[code]){st.textContent='✓ Скидка '+Math.round(buy[code].pct*100)+'% на заказ. Примените при оплате.';st.className='promo-status ok';toast('Промокод '+code+' действителен.');}
  else if(top[code]){st.textContent='✓ Бонус '+(top[code].pct?Math.round(top[code].pct*100)+'%':money(top[code].fix))+' к пополнению.';st.className='promo-status ok';toast('Промокод '+code+' действителен.');}
  else{st.textContent='Промокод не найден.';st.className='promo-status err';return}
  const u=user();
  if(u){if(!u.savedPromos)u.savedPromos=[];if(!u.savedPromos.includes(code))u.savedPromos.push(code);save();refreshUI();}
});

/* ---------- Checkout ---------- */
let checkoutStep=1;
function setStep(n){
  checkoutStep=n;
  $$('.step').forEach(s=>{const i=+s.dataset.step;s.classList.toggle('active',i===n);s.classList.toggle('done',i<n)});
  $$('.step-panel').forEach(p=>p.classList.toggle('hidden',+p.dataset.panel!==n));
  if(n===3)updateSum();
}
function totals(){const base=pending.unit*(+$('#qty').value||1),disc=Math.round(base*promoDisc);return{base,disc,total:base-disc}}
function updateSum(){
  const t=totals(),u=user();
  $('#checkoutSum').innerHTML=`<div><span>Стоимость</span><b>${money(t.base)}</b></div>`+(t.disc?`<div class="ok"><span>Скидка ${esc(promoCode)} (−${Math.round(promoDisc*100)}%)</span><b>−${money(t.disc)}</b></div>`:'')+`<div class="total"><span>К оплате</span><b>${money(t.total)}</b></div><div><span>Ваш баланс</span><b>${money(u.balance)}</b></div>`;
  $('#payBtn').textContent=u.balance>=t.total?'Оплатить '+money(t.total):'Пополнить баланс и оплатить';
}
function startCheckout(item){
  if(!user()){toast('Войдите или зарегистрируйтесь, чтобы оформить заказ.');openAuth('login',()=>startCheckout(item));return}
  pending=item;promoDisc=0;promoCode='';
  const isHotel=item.type==='hotel'||item.type==='tour',n=isHotel?14:4;
  $('#checkoutTitle').textContent=item.title;
  $('#checkoutDescription').textContent=item.sub+' · '+fmtDate(item.date);
  $('#qtyLabel').textContent=item.type==='hotel'?'Количество ночей':item.type==='tour'?'Количество туристов':'Количество пассажиров';
  $('#qty').innerHTML=Array.from({length:n},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('');
  $('#qty').value=item.type==='hotel'?'3':item.type==='tour'?String(item.nights||7):'1';
  $('#guestName').value=user().name;$('#checkoutPromo').value='';$('#promoStatus').textContent='';$('#promoStatus').className='promo-status';
  $('#checkoutProgress').classList.add('hidden');$('#checkoutSuccess').classList.add('hidden');$('#checkoutForm').querySelectorAll('.step-panel, .steps, #payBtn').forEach(el=>el.classList.remove('hidden'));
  setStep(1);updateSum();
  if(!$('#checkoutDialog').open)$('#checkoutDialog').showModal();
}
$('#qty').addEventListener('change',updateSum);
$('#stepNext1').addEventListener('click',()=>{if(!$('#guestName').value.trim()){toast('Укажите имя.');return}setStep(2)});
$('#stepNext2').addEventListener('click',()=>setStep(3));
$('#stepBack3').addEventListener('click',()=>setStep(2));
$('#applyPromo').addEventListener('click',()=>{
  const c=$('#checkoutPromo').value.trim().toUpperCase();
  const st=$('#promoStatus');
  if(!c){st.textContent='Введите промокод.';st.className='promo-status err';return}
  const promos=getBuyPromos();
  if(!promos[c]){st.textContent='Промокод не найден.';st.className='promo-status err';promoDisc=0;promoCode='';return}
  promoDisc=promos[c].pct||0;promoCode=c;
  st.textContent='Промокод '+c+' применён: −'+(promos[c].pct?Math.round(promos[c].pct*100)+'%':money(promos[c].fix||0));
  st.className='promo-status ok';updateSum();
});

function makeBooking(it,qty,guest,t){
  const b={id:'TM'+Math.random().toString(36).slice(2,8).toUpperCase(),type:it.type,title:it.title,sub:it.sub,qty,guest,paid:t.total,promo:promoCode,created:Date.now(),date:it.date,img:it.img};
  if(it.type==='flight'){
    b.seat=(10+Math.floor(Math.random()*25))+rnd(['A','B','C','D','E','F']);
    b.gate=rnd(['A','B','C','D'])+(1+Math.floor(Math.random()*20));
    b.time=String(6+Math.floor(Math.random()*16)).padStart(2,'0')+':'+rnd(['05','20','35','50']);
  }else b.room=String(100*(1+Math.floor(Math.random()*9))+1+Math.floor(Math.random()*20));
  return b;
}
$('#checkoutForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const u=user();if(!u||!pending)return;
  const t=totals();
  if(u.balance<t.total){$('#checkoutDialog').close();$('#topupAmount').value=Math.max(100,Math.ceil((t.total-u.balance)/100)*100);go('wallet');toast('Не хватает '+money(t.total-u.balance)+'.');return}
  $$('.step-panel, .steps, #payBtn').forEach(el=>el.classList.add('hidden'));
  $('#checkoutProgress').classList.remove('hidden');
  await new Promise(r=>setTimeout(r,900));
  u.balance-=t.total;
  const b=makeBooking(pending,+$('#qty').value||1,$('#guestName').value.trim(),t);
  u.bookings.unshift(b);u.tx.unshift({t:'Оплата: '+pending.title,a:-t.total,d:Date.now()});
  save();refreshUI();
  $('#checkoutProgress').classList.add('hidden');
  $('#checkoutSuccess').classList.remove('hidden');
  fireConfetti();
  await new Promise(r=>setTimeout(r,1200));
  $('#checkoutDialog').close();pending=null;showTicket(b);toast('Оплачено. Ваш билет готов.');
});

/* Confetti */
const canvas=$('#confetti');const ctx=canvas.getContext('2d');
let confettiParticles=[],confettiRaf=null;
function fireConfetti(){
  canvas.width=innerWidth;canvas.height=innerHeight;canvas.classList.add('on');
  confettiParticles=Array.from({length:80},()=>({x:innerWidth/2,y:innerHeight/2,vx:(Math.random()-.5)*12,vy:(Math.random()-.5)*12-4,size:4+Math.random()*6,color:['#a58aff','#f2a5dc','#43d7a5','#ffd479','#7861f6'][Math.floor(Math.random()*5)],rot:Math.random()*Math.PI,rotv:(Math.random()-.5)*.3,life:1}));
  if(confettiRaf)cancelAnimationFrame(confettiRaf);
  const tick=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);let alive=false;confettiParticles.forEach(p=>{p.vy+=.4;p.x+=p.vx;p.y+=p.vy;p.rot+=p.rotv;p.life-=.012;if(p.life>0){alive=true;ctx.save();ctx.globalAlpha=Math.max(0,p.life);ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size*1.6);ctx.restore()}});if(alive)confettiRaf=requestAnimationFrame(tick);else{canvas.classList.remove('on');ctx.clearRect(0,0,canvas.width,canvas.height)}};tick();
}

/* ---------- Ticket ---------- */
function qr(code){
  let s=parseInt(hash(code),36)||1;const r=()=>(s=(s*1664525+1013904223)>>>0)/4294967296,N=21;let o='';
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const fin=(x<7&&y<7)||(x>13&&y<7)||(x<7&&y>13);let on;
    if(fin){const lx=x<7?x:x-14,ly=y<7?y:y-14;on=lx===0||lx===6||ly===0||ly===6||(lx>=2&&lx<=4&&ly>=2&&ly<=4)}else on=r()>.5;
    if(on)o+=`<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return `<svg class="qr" viewBox="-1 -1 23 23" shape-rendering="crispEdges" fill="#171a27"><rect x="-1" y="-1" width="23" height="23" fill="#fff"/>${o}</svg>`;
}
function showTicket(b){
  const f=b.type==='flight',out=new Date(new Date(b.date).getTime()+b.qty*864e5);
  const cell=(l,v)=>`<div><small>${l}</small><b>${esc(v)}</b></div>`;
  const cells=f?cell('Пассажир',b.guest)+cell('Дата',fmtDate(b.date))+cell('Вылет',b.time)+cell('Выход',b.gate)+cell('Место',b.seat)+cell('Пассажиров',b.qty)
    :cell('Гость',b.guest)+cell('Заезд',fmtDate(b.date))+cell('Выезд',fmtDate(out))+cell('Номер',b.room)+cell('Ночей',b.qty)+cell('Оплачено',money(b.paid));
  const heroImg=b.img?`<img src="${imgU(b.img,600)}" style="width:100%;height:120px;object-fit:cover" alt="">`:'';
  $('#ticketBody').innerHTML=`<div class="ticket">${heroImg}<div class="t-head"><span>✈ TravelMate</span><b>${f?'Посадочный талон':b.type==='tour'?'Тур':'Ваучер'}</b></div><div class="t-main"><div><small>${f?'Маршрут':'Название'}</small><h3>${esc(b.title)}</h3><p>${esc(b.sub)}</p></div><div class="t-grid">${cells}</div></div><div class="t-foot"><div><small>Код бронирования</small><b>${b.id}</b><small>Демо-билет, недействителен</small></div>${qr(b.id)}</div></div>`;
  if(!$('#ticketDialog').open)$('#ticketDialog').showModal();
}
$('#printTicket').addEventListener('click',()=>window.print());
function renderBookings(){
  const u=user(),el=$('#bookingList'),list=u?u.bookings:[];
  el.classList.toggle('empty-state',!list.length);
  el.innerHTML=list.length?list.map(b=>`<article class="result-card"><img src="${b.img?imgU(b.img,300):imgU('photo-1488646953014-85cb44e25828',300)}" alt=""><div class="result-info"><h3>${esc(b.title)}</h3><p>${esc(b.sub)} · ${fmtDate(b.date)}</p><p>Код ${b.id} · оплачено ${money(b.paid)}</p></div><span class="tag">Оплачено</span><button class="primary" data-ticket="${b.id}">Открыть билет</button></article>`).join(''):(u?'Здесь появятся твои билеты и бронирования.':'Войдите в аккаунт, чтобы увидеть свои бронирования.');
}
$('#bookingList').addEventListener('click',e=>{
  const b=e.target.closest('[data-ticket]');if(!b||!user())return;
  const x=user().bookings.find(k=>k.id===b.dataset.ticket);if(x)showTicket(x);
});

/* ---------- Favorites ---------- */
$$('[data-favorite]').forEach(b=>b.addEventListener('click',()=>{
  const u=user();if(!u){toast('Войдите, чтобы сохранять избранное.');openAuth('login');return}
  const n=b.dataset.favorite,has=u.favorites.includes(n);
  u.favorites=has?u.favorites.filter(x=>x!==n):[...u.favorites,n];
  save();refreshUI();toast(has?'Удалено из избранного':'Добавлено в избранное');
}));
function renderFavorites(){
  const u=user(),el=$('#favoriteList'),list=u?u.favorites:[];
  el.classList.toggle('empty-state',!list.length);
  el.innerHTML=list.length?list.map((n,i)=>`<article class="result-card"><img src="${imgU('photo-1488646953014-85cb44e25828',300)}" alt=""><div class="result-info"><h3>${esc(n)}</h3><p>Сохранено в избранном</p></div><button class="primary" data-remove="${i}">Убрать</button></article>`).join(''):(u?'Сохраняй понравившиеся варианты сердечком.':'Войдите в аккаунт, чтобы сохранять избранное.');
}
$('#favoriteList').addEventListener('click',e=>{
  const b=e.target.closest('[data-remove]'),u=user();if(!b||!u)return;
  u.favorites.splice(+b.dataset.remove,1);save();refreshUI();renderFavorites();
});

/* ---------- Wallet ---------- */
function renderWallet(){
  const u=user();if(!u)return;
  $('#walletBalance').textContent=money(u.balance);
  $('#txList').innerHTML=u.tx.length?u.tx.map(t=>`<article class="result-card"><div class="result-info"><h3>${esc(t.t)}</h3><p>${new Date(t.d).toLocaleString('ru-RU')}</p></div><div class="price ${t.a<0?'neg':'pos'}">${t.a<0?'−':'+'}${money(Math.abs(t.a))}</div></article>`).join(''):'<div class="empty-state">Операций пока нет.</div>';
}
$$('#amountChips [data-amount]').forEach(b=>b.addEventListener('click',()=>{$('#topupAmount').value=b.dataset.amount}));
$('#cardNum').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,16).replace(/(.{4})/g,'$1 ').trim()});
$('#cardExp').addEventListener('input',e=>{let v=e.target.value.replace(/\D/g,'').slice(0,4);if(v.length>2)v=v.slice(0,2)+'/'+v.slice(2);e.target.value=v});
$('#cardCvc').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\D/g,'').slice(0,3)});
$('#topupForm').addEventListener('submit',e=>{
  e.preventDefault();
  const u=user();if(!u){openAuth('login');return}
  const amt=Math.floor(+$('#topupAmount').value),card=$('#cardNum').value.replace(/\s/g,''),exp=$('#cardExp').value.trim(),cvc=$('#cardCvc').value.trim();
  if(!(amt>=100&&amt<=500000)){toast('Сумма 100–500 000 ₽.');return}
  if(!/^\d{16}$/.test(card)){toast('16 цифр карты.');return}
  if(!/^(0[1-9]|1[0-2])\/\d{2}$/.test(exp)){toast('Срок ММ/ГГ.');return}
  if(!/^\d{3}$/.test(cvc)){toast('CVC 3 цифры.');return}
  const code=$('#topupPromo').value.trim().toUpperCase();let bonus=0;
  if(code){const p=getTopPromos()[code];if(!p){toast('Промокод не найден.');return}if(u.used.includes(code)){toast('Уже использован.');return}bonus=p.pct?Math.round(amt*p.pct):p.fix;u.used.push(code);}
  u.balance+=amt+bonus;
  u.tx.unshift({t:'Пополнение картой •••• '+card.slice(-4),a:amt,d:Date.now()});
  if(bonus)u.tx.unshift({t:'Бонус по промокоду '+code,a:bonus,d:Date.now()});
  save();refreshUI();renderWallet();$('#topupForm').reset();
  const chip=$('#balanceChip');chip.classList.remove('bump');void chip.offsetWidth;chip.classList.add('bump');
  toast('Пополнено на '+money(amt+bonus)+(bonus?' (бонус '+money(bonus)+')':'')+'.');
});

/* ---------- Reviews carousel ---------- */
const reviewsList=[
  {name:'Алина К.',text:'Потрясающий сервис! Быстро, удобно, красиво. ✨',rating:5,date:'12.11.2026'},
  {name:'Дмитрий О.',text:'Купил билет за 2 минуты. Приложение супер!',rating:5,date:'10.11.2026'},
  {name:'Мария С.',text:'Нашла отель в Санторини мечты. Спасибо!',rating:5,date:'09.11.2026'},
  {name:'Иван П.',text:'Хорошо, но хотелось бы больше фильтров.',rating:4,date:'07.11.2026'},
  {name:'Ольга Т.',text:'Промокоды реально работают, сэкономила 15%.',rating:5,date:'05.11.2026'},
  {name:'Сергей М.',text:'Удобная оплата с кошелька. Билет сразу.',rating:5,date:'03.11.2026'},
  {name:'Екатерина В.',text:'Тур в Дубай — полный восторг! Всё включено.',rating:5,date:'01.11.2026'},
  {name:'Артём Н.',text:'Быстрая поддержка, помогли с выбором.',rating:5,date:'28.10.2026'},
  {name:'Юлия Р.',text:'Бали — это сказка. Отель превзошёл ожидания.',rating:5,date:'25.10.2026'},
  {name:'Павел Д.',text:'Норм, но цены могли быть ниже.',rating:4,date:'22.10.2026'},
  {name:'Наталья Б.',text:'Летаю только через TravelMate уже год!',rating:5,date:'20.10.2026'},
  {name:'Максим Л.',text:'Токио осенью — незабываемо. Рекомендую!',rating:5,date:'18.10.2026'},
];
let reviewIdx=0,reviewTimer=null,reviewPaused=false;
function renderReviewSlide(){
  const r=reviewsList[reviewIdx],slide=$('#reviewSlide');
  slide.classList.add('leaving');
  setTimeout(()=>{
    slide.innerHTML=`<span class="avatar">${esc(r.name.charAt(0))}</span><b>${esc(r.name)}</b><small>${r.date}</small><span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</span><p>${esc(r.text)}</p>`;
    slide.classList.remove('leaving');slide.classList.add('entering');
    requestAnimationFrame(()=>slide.classList.remove('entering'));
    $$('#carouselDots button').forEach((b,i)=>b.classList.toggle('active',i===reviewIdx));
  },350);
}
function initCarousel(){
  const dots=$('#carouselDots');
  dots.innerHTML=reviewsList.map((_,i)=>`<button data-dot="${i}" aria-label="Отзыв ${i+1}"></button>`).join('');
  dots.addEventListener('click',e=>{const b=e.target.closest('[data-dot]');if(!b)return;reviewIdx=+b.dataset.dot;renderReviewSlide();resetTimer()});
  $('#reviewSlide').addEventListener('mouseenter',()=>reviewPaused=true);
  $('#reviewSlide').addEventListener('mouseleave',()=>reviewPaused=false);
  renderReviewSlide();resetTimer();
}
function resetTimer(){clearInterval(reviewTimer);reviewTimer=setInterval(()=>{if(reviewPaused)return;reviewIdx=(reviewIdx+1)%reviewsList.length;renderReviewSlide()},4000)}
initCarousel();
$('#showReviews').addEventListener('click',()=>$('#reviewDialog').showModal());
$('#reviewForm').addEventListener('submit',e=>{e.preventDefault();$('#reviewDialog').close();toast('Спасибо за отзыв!')});

/* ============================================================
   ADMIN
   ============================================================ */
function adminGuard(){if(!isAdmin()){toast('Доступ только для администратора.');return false}return true}

function renderAdmin(){
  if(!adminGuard())return;
  const users=Object.values(db.users);
  const totalBal=users.reduce((s,u)=>s+(u.balance||0),0);
  const totalBook=users.reduce((s,u)=>s+(u.bookings?.length||0),0);
  const totalTx=users.reduce((s,u)=>s+(u.tx?.length||0),0);
  $('#adminStats').innerHTML=`
    <div class="admin-stat"><small>Пользователей</small><strong>${users.length}</strong></div>
    <div class="admin-stat"><small>Суммарный баланс</small><strong>${money(totalBal)}</strong></div>
    <div class="admin-stat"><small>Бронирований</small><strong>${totalBook}</strong></div>
    <div class="admin-stat"><small>Транзакций</small><strong>${totalTx}</strong></div>`;
  renderChart();renderTop();renderAdminUsers();renderAdminBookings();renderAdminTx();renderAdminPromos();renderAudit();
}
function renderChart(){
  const days=14;
  const data=Array.from({length:days},(_,i)=>{
    const day=new Date();day.setDate(day.getDate()-(days-1-i));day.setHours(0,0,0,0);
    const next=new Date(day);next.setDate(next.getDate()+1);
    const cnt=Object.values(db.users).reduce((s,u)=>s+(u.tx||[]).filter(t=>t.d>=day.getTime()&&t.d<next.getTime()).length,0);
    return{label:day.getDate(),count:cnt};
  });
  const max=Math.max(1,...data.map(d=>d.count));
  $('#adminChart').innerHTML=data.map(d=>`<div class="bar" style="height:${(d.count/max)*100}%" title="${d.count}"><span>${d.label}</span></div>`).join('');
}
function renderTop(){
  const users=Object.values(db.users).sort((a,b)=>(b.balance||0)-(a.balance||0)).slice(0,5);
  $('#adminTop').innerHTML=users.length?users.map((u,i)=>`<div class="row"><span>${i+1}. ${esc(u.name)}</span><b>${money(u.balance||0)}</b></div>`).join(''):'<div class="muted">Нет пользователей</div>';
}
let adminSearchQuery='',adminSortKey='created';
$('#adminSearch').addEventListener('input',e=>{adminSearchQuery=e.target.value.trim().toLowerCase();renderAdminUsers()});
$('#adminSort').addEventListener('change',e=>{adminSortKey=e.target.value;renderAdminUsers()});
function renderAdminUsers(){
  const q=adminSearchQuery;
  let users=Object.values(db.users).filter(u=>!q||u.email.toLowerCase().includes(q)||u.name.toLowerCase().includes(q));
  users.sort((a,b)=>{
    if(adminSortKey==='balance')return (b.balance||0)-(a.balance||0);
    if(adminSortKey==='bookings')return (b.bookings?.length||0)-(a.bookings?.length||0);
    if(adminSortKey==='name')return a.name.localeCompare(b.name);
    return (b.created||0)-(a.created||0);
  });
  $('#adminUsersTable tbody').innerHTML=users.map(u=>`
    <tr>
      <td>${esc(u.name)}${u.email===ADMIN_EMAIL?' <span style="color:#ffd479">⚙</span>':''}</td>
      <td>${esc(u.email)}</td>
      <td class="bal">${money(u.balance||0)}</td>
      <td>${u.bookings?.length||0}</td>
      <td>${u.banned?'<span class="banned">Забанен</span>':'<span style="color:var(--green)">Активен</span>'}</td>
      <td>${u.created?fmtDateShort(u.created):'—'}</td>
      <td><div class="actions">
        <button data-edit="${esc(u.email)}">✎</button>
        <button data-add-bal="${esc(u.email)}">＋₽</button>
        <button data-toggle-ban="${esc(u.email)}">${u.banned?'✓':'⛔'}</button>
        <button class="danger" data-del="${esc(u.email)}">✕</button>
      </div></td>
    </tr>`).join('')||'<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">Не найдено</td></tr>';
}
$('#adminUsersTable').addEventListener('click',e=>{
  if(!adminGuard())return;
  const edit=e.target.closest('[data-edit]');if(edit){openAdminUser(edit.dataset.edit);return}
  const addBal=e.target.closest('[data-add-bal]');if(addBal){$('#adminBalEmail').value=addBal.dataset.addBal;$('#adminBalAmount').value=1000;$('#adminBalNote').focus();return}
  const tog=e.target.closest('[data-toggle-ban]');
  if(tog){const email=tog.dataset.toggleBan;if(email===ADMIN_EMAIL){toast('Нельзя забанить админа.');return}const u=db.users[email];if(!u)return;u.banned=!u.banned;audit('ban_toggle',email+' → '+(u.banned?'бан':'разбан'));save();renderAdminUsers();toast(u.banned?'Забанен.':'Разбанен.');return}
  const del=e.target.closest('[data-del]');
  if(del){const email=del.dataset.del;if(email===ADMIN_EMAIL){toast('Нельзя удалить админа.');return}if(!confirm('Удалить '+email+'?'))return;delete db.users[email];if(db.session===email)db.session=null;audit('user_delete',email);save();refreshUI();renderAdmin();toast('Удалён.')}
});
let editingEmail=null;
function openAdminUser(email){const u=db.users[email];if(!u)return;editingEmail=email;$('#adminUserEmail').textContent=email;$('#adminUserName').value=u.name;$('#adminUserEmailEdit').value=u.email;$('#adminUserPass').value='';$('#adminUserBalance').textContent=money(u.balance||0);$('#adminUserBookings').textContent=u.bookings?.length||0;$('#adminUserDialog').showModal()}
$('#adminUserForm').addEventListener('submit',e=>{
  e.preventDefault();if(!adminGuard()||!editingEmail)return;
  const u=db.users[editingEmail];if(!u)return;
  const nm=$('#adminUserName').value.trim();if(nm)u.name=nm;
  const newEmail=$('#adminUserEmailEdit').value.trim().toLowerCase();
  if(newEmail&&newEmail!==editingEmail){if(db.users[newEmail]){toast('Email занят.');return}delete db.users[editingEmail];u.email=newEmail;db.users[newEmail]=u;if(db.session===editingEmail)db.session=newEmail;editingEmail=newEmail}
  const ps=$('#adminUserPass').value;if(ps){if(ps.length<4){toast('Пароль ≥4.');return}u.pass=hash(ps+':'+u.email)}
  audit('user_edit',u.email);save();$('#adminUserDialog').close();refreshUI();renderAdmin();toast('Обновлено.');
});
$('#adminUserDelete').addEventListener('click',()=>{
  if(!adminGuard()||!editingEmail)return;
  if(editingEmail===ADMIN_EMAIL){toast('Нельзя удалить админа.');return}
  if(!confirm('Удалить '+editingEmail+'?'))return;
  delete db.users[editingEmail];if(db.session===editingEmail)db.session=null;audit('user_delete',editingEmail);
  $('#adminUserDialog').close();save();refreshUI();renderAdmin();toast('Удалён.');
});
$('#adminBalApply').addEventListener('click',()=>{
  if(!adminGuard())return;
  const email=$('#adminBalEmail').value.trim().toLowerCase(),amount=Math.round(+$('#adminBalAmount').value),note=$('#adminBalNote').value.trim()||'Изменение баланса';
  const u=db.users[email];if(!u){toast('Не найден.');return}if(!amount){toast('Сумма.');return}
  if((u.balance||0)+amount<0){toast('Баланс <0.');return}
  u.balance=(u.balance||0)+amount;u.tx=u.tx||[];u.tx.unshift({t:note+(amount>0?' (+)':' (-)'),a:amount,d:Date.now()});
  audit('balance',email+': '+(amount>0?'+':'')+amount);save();refreshUI();renderAdmin();toast('OK.');
});
$('#adminMassApply').addEventListener('click',()=>{
  if(!adminGuard())return;
  const amount=Math.round(+$('#adminMassAmount').value),target=$('#adminMassTarget').value,action=$('#adminMassAction').value;
  if(!amount||amount<=0){toast('>0');return}
  const delta=action==='sub'?-amount:amount;let count=0;
  Object.values(db.users).forEach(u=>{
    if(target==='active'&&!(u.bookings?.length))return;
    if(target==='inactive'&&(u.bookings?.length))return;
    if((u.balance||0)+delta<0)return;
    u.balance=(u.balance||0)+delta;u.tx=u.tx||[];u.tx.unshift({t:'Массовая операция',a:delta,d:Date.now()});count++;
  });
  audit('mass_balance',action+' '+amount+' → '+target+', '+count);save();refreshUI();renderAdmin();toast('Обработано: '+count);
});
$('#adminBonusAll').addEventListener('click',()=>{
  if(!adminGuard())return;
  const amount=Math.round(+prompt('Сколько ₽ каждому?','1000'));if(!amount||amount<=0)return;
  Object.values(db.users).forEach(u=>{u.balance=(u.balance||0)+amount;u.tx=u.tx||[];u.tx.unshift({t:'Бонус от админа',a:amount,d:Date.now()})});
  audit('bonus_all',amount);save();refreshUI();renderAdmin();toast('+'+money(amount)+' всем.');
});
$('#adminResetAll').addEventListener('click',()=>{
  if(!adminGuard())return;if(!confirm('Сбросить ВСЁ?'))return;
  db={users:{},session:null,promos:{},audit:[]};save();refreshUI();go('home');toast('Сброшено.');
});
$('#adminExport').addEventListener('click',()=>{
  if(!adminGuard())return;
  const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download='travelmate-'+Date.now()+'.json';a.click();URL.revokeObjectURL(url);toast('Экспорт.');
});
$('#adminImportBtn').addEventListener('click',()=>$('#adminImportFile').click());
$('#adminImportFile').addEventListener('change',e=>{
  const f=e.target.files[0];if(!f||!adminGuard())return;
  const r=new FileReader();r.onload=()=>{try{const data=JSON.parse(r.result);if(!data.users){toast('Неверный формат.');return}if(!confirm('Заменить данные?'))return;db=data;if(!db.promos)db.promos={};if(!Array.isArray(db.audit))db.audit=[];save();refreshUI();renderAdmin();toast('Импорт.')}catch(err){toast('Ошибка.')}};r.readAsText(f);e.target.value='';
});
let adminBookingsQuery='';
$('#adminBookingsSearch').addEventListener('input',e=>{adminBookingsQuery=e.target.value.trim().toLowerCase();renderAdminBookings()});
function renderAdminBookings(){
  const q=adminBookingsQuery;const rows=[];
  Object.values(db.users).forEach(u=>(u.bookings||[]).forEach(b=>{if(q&&!(b.id.toLowerCase().includes(q)||b.title.toLowerCase().includes(q)||u.email.toLowerCase().includes(q)))return;rows.push({...b,owner:u.email})}));
  rows.sort((a,b)=>b.created-a.created);
  $('#adminBookingsTable tbody').innerHTML=rows.length?rows.map(b=>`<tr><td>${esc(b.id)}</td><td>${b.type==='flight'?'✈':b.type==='tour'?'◉':'▣'}</td><td>${esc(b.title)}</td><td>${esc(b.owner)}</td><td class="bal">${money(b.paid)}</td><td>${fmtDateShort(b.created)}</td></tr>`).join(''):'<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:20px">Нет</td></tr>';
}
function renderAdminTx(){
  const rows=[];Object.values(db.users).forEach(u=>(u.tx||[]).forEach(t=>rows.push({...t,owner:u.email})));
  rows.sort((a,b)=>b.d-a.d);
  $('#adminTxTable tbody').innerHTML=rows.length?rows.map(t=>`<tr><td>${esc(t.owner)}</td><td>${esc(t.t)}</td><td class="${t.a<0?'neg':'pos'}">${t.a<0?'−':'+'}${money(Math.abs(t.a))}</td><td>${new Date(t.d).toLocaleString('ru-RU')}</td></tr>`).join(''):'<tr><td colspan="4" style="text-align:center;color:var(--muted);padding:20px">Нет</td></tr>';
}
function renderAdminPromos(){
  const list=[];const buy=getBuyPromos(),top=getTopPromos();
  for(const k in buy)list.push({scope:'buy',code:k,pct:buy[k].pct,fix:buy[k].fix,def:!!buyPromosDefault[k]});
  for(const k in top)list.push({scope:'topup',code:k,pct:top[k].pct,fix:top[k].fix,def:!!topPromosDefault[k]});
  $('#adminPromoList').innerHTML=list.map(p=>`<div class="admin-promo-item"><div><b>${esc(p.code)}</b> · ${p.scope==='buy'?'оплата':'пополнение'} · ${p.pct?Math.round(p.pct*100)+'%':p.fix+' ₽'} ${p.def?'<span class="muted">(встроенный)</span>':''}</div>${p.def?'':`<button data-del-promo="${p.scope}:${esc(p.code)}">✕</button>`}</div>`).join('');
}
$('#adminPromoAdd').addEventListener('click',()=>{
  if(!adminGuard())return;
  const code=$('#adminPromoCode').value.trim().toUpperCase(),type=$('#adminPromoType').value,value=+$('#adminPromoValue').value,scope=$('#adminPromoScope').value;
  if(!code||!value){toast('Заполните.');return}
  if(!db.promos[scope])db.promos[scope]={};
  db.promos[scope][code]=type==='pct'?{pct:value/100}:{fix:value};
  audit('promo_add',scope+':'+code);save();renderAdminPromos();$('#adminPromoCode').value='';toast('Добавлен.');
});
$('#adminPromoList').addEventListener('click',e=>{
  const b=e.target.closest('[data-del-promo]');if(!b||!adminGuard())return;
  const [scope,code]=b.dataset.delPromo.split(':');
  if(db.promos[scope])delete db.promos[scope][code];
  audit('promo_del',scope+':'+code);save();renderAdminPromos();toast('Удалён.');
});
function renderAudit(){
  $('#adminAudit').innerHTML=db.audit.length?db.audit.slice(0,50).map(a=>`<div class="row"><span>${esc(a.action)} · ${esc(a.details||'')}</span><small>${new Date(a.at).toLocaleString('ru-RU')}</small></div>`).join(''):'<div class="muted">Нет действий.</div>';
}

/* ---------- Init ---------- */
renderFlights();renderHotels();renderTours();refreshUI();