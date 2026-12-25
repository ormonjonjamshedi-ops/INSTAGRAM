// The people and the posts of the demo. Only text: fill-demo.ts puts it into the database.
// The photos and the videos are in backend/demo, their authors are in backend/demo/SOURCES.md.

export type DemoPerson = {
  username: string;
  fullName: string;
  bio: string;
  isPrivate?: boolean;
  follows: string[];
  asksToFollow?: string[]; // requests that wait for an answer
};

type Reply = { by: string; text: string; likes?: number };
export type DemoComment = Reply & { replies?: Reply[] };

export type DemoPost = {
  key: string; // never change it: the id of the post is made from it
  by: string;
  daysAgo: number;
  photos: string[];
  video?: string; // instead of photos: a post with one video is a reel
  caption: string;
  likes: number;
  comments: DemoComment[];
  savedBy?: string[];
  repostedBy?: string[];
};

export const people: DemoPerson[] = [
  { username: 'zarina.safar', fullName: 'Зарина Каримова', bio: 'Сафар, харита ва як ҷузвдон ✈️', follows: ['rustam.kuh', 'nigina.kitob', 'farhod.aks', 'madina.choy', 'shahlo.gul', 'malika.oshpaz', 'parvina.subh'] },
  { username: 'rustam.kuh', fullName: 'Рустам Назаров', bio: 'Ҳар ҳафта як қулла ⛰️', follows: ['zarina.safar', 'farhod.aks', 'jahongir.roh', 'iskandar.sayr', 'somon.shahr'] },
  { username: 'nigina.kitob', fullName: 'Нигина Раҳимова', bio: 'Китоб, тирамоҳ ва оромӣ 📖', follows: ['zarina.safar', 'madina.choy', 'shahlo.gul', 'daler.musiqi', 'parvina.subh', 'malika.oshpaz'] },
  { username: 'farhod.aks', fullName: 'Фарҳод Саидов', bio: 'Суратгир. Рӯшноиро меҷӯям 📷', follows: ['zarina.safar', 'rustam.kuh', 'jahongir.roh', 'daler.musiqi', 'somon.shahr', 'nigina.kitob'], asksToFollow: ['parvina.subh'] },
  { username: 'madina.choy', fullName: 'Мадина Юсуфова', bio: 'Чой аввал, гап баъд ☕', follows: ['nigina.kitob', 'malika.oshpaz', 'shahlo.gul', 'zarina.safar', 'parvina.subh'] },
  { username: 'jahongir.roh', fullName: 'Ҷаҳонгир Шарипов', bio: 'Роҳ аз манзил зеботар аст 🛣️', follows: ['rustam.kuh', 'farhod.aks', 'iskandar.sayr', 'somon.shahr', 'zarina.safar'] },
  { username: 'shahlo.gul', fullName: 'Шаҳло Азизова', bio: 'Гулҳои ман аз ман беҳтар менамоянд 🌸', follows: ['malika.oshpaz', 'nigina.kitob', 'madina.choy', 'parvina.subh', 'farhod.aks'] },
  { username: 'daler.musiqi', fullName: 'Далер Ҳакимов', bio: 'Мусиқӣ, консерт, пластинка 🎶', follows: ['somon.shahr', 'farhod.aks', 'nigina.kitob', 'jahongir.roh'], asksToFollow: ['parvina.subh'] },
  { username: 'malika.oshpaz', fullName: 'Малика Собирова', bio: 'Дастурҳои содда барои ҳар рӯз 🥗', follows: ['madina.choy', 'shahlo.gul', 'nigina.kitob', 'zarina.safar', 'parvina.subh', 'iskandar.sayr'] },
  { username: 'somon.shahr', fullName: 'Сомон Қодиров', bio: 'Барномасоз. Пиёда аз шаҳр мегузарам 🚶', follows: ['daler.musiqi', 'farhod.aks', 'rustam.kuh', 'jahongir.roh', 'iskandar.sayr'] },
  { username: 'parvina.subh', fullName: 'Парвина Олимова', bio: 'Танҳо барои дӯстон 🌅', isPrivate: true, follows: ['zarina.safar', 'nigina.kitob', 'shahlo.gul', 'malika.oshpaz', 'madina.choy', 'farhod.aks'] },
  { username: 'iskandar.sayr', fullName: 'Искандар Муродов', bio: 'Ману сагам Барс дар табиат 🐾', follows: ['rustam.kuh', 'jahongir.roh', 'somon.shahr', 'malika.oshpaz', 'zarina.safar'] },
];

export const posts: DemoPost[] = [
  // Zarina
  { key: 'islands', by: 'zarina.safar', daysAgo: 0.3, photos: ['islands'], likes: 11, savedBy: ['nigina.kitob', 'jahongir.roh'], repostedBy: ['farhod.aks'],
    caption: 'Хонаҳои сафед, осмони кабуд. Аз ин ҷо рафтан намехоҳам 💙 #сафар #баҳр',
    comments: [
      { by: 'nigina.kitob', text: 'Мисли саҳифаи китоб! Кай моро ҳам мебарӣ?', likes: 4, replies: [{ by: 'zarina.safar', text: 'Тобистон, ҷузвдонро тайёр кун 😄', likes: 3 }] },
      { by: 'farhod.aks', text: 'Рӯшноӣ олиҷаноб аст. Соати чанд гирифтӣ?', replies: [{ by: 'zarina.safar', text: 'Субҳ, тақрибан соати 8' }] },
      { by: 'madina.choy', text: 'Дар он балкон як пиёла чой мебуд… ☕', likes: 2 },
    ] },
  { key: 'balloon', by: 'zarina.safar', daysAgo: 8.2, photos: ['balloon'], likes: 8, savedBy: ['malika.oshpaz'],
    caption: 'Пуфаки ҳавоӣ аз болои нахлҳо гузашт. Як рӯз ман ҳам менишинам! #сафар #осмон',
    comments: [{ by: 'jahongir.roh', text: 'Ман дар замин мемонам, ман ронанда ҳастам 😅', likes: 5 }, { by: 'rustam.kuh', text: 'Аз он боло кӯҳҳо ҳам намоёнанд?' }] },
  { key: 'canal', by: 'zarina.safar', daysAgo: 19.4, photos: ['canal', 'courtyard'], likes: 9, savedBy: ['nigina.kitob', 'somon.shahr'],
    caption: 'Шаҳре, ки ба ҷойи кӯча об дорад. Дар сурати дуюм ҳавлии ҳамсоя 🧺 #сафар #шаҳр',
    comments: [{ by: 'somon.shahr', text: 'Ин ҷо пиёда гаштан чӣ хел аст?', replies: [{ by: 'zarina.safar', text: 'Беҳтарин! Танҳо пулҳо бисёранд' }] }, { by: 'shahlo.gul', text: 'Рангҳо! 😍', likes: 1 }] },
  // Rustam
  { key: 'peaks', by: 'rustam.kuh', daysAgo: 0.8, photos: ['snow-peaks', 'ridge', 'lake-peak'], likes: 10, savedBy: ['iskandar.sayr', 'farhod.aks'], repostedBy: ['iskandar.sayr', 'jahongir.roh'],
    caption: 'Се рӯз роҳ, се манзара. Пойҳо дард мекунанд, дил шод аст ⛰️ #кӯҳ #табиат #сафар',
    comments: [
      { by: 'iskandar.sayr', text: 'Дафъаи оянда маро ҳам бигир!', likes: 3, replies: [{ by: 'rustam.kuh', text: 'Албатта, вале Барс рюкзаки худро худаш мебардорад 🐾', likes: 6 }] },
      { by: 'farhod.aks', text: 'Сурати сеюм барои девор аст', likes: 2 },
      { by: 'zarina.safar', text: 'Хунук набуд?', replies: [{ by: 'rustam.kuh', text: 'Шабона то минус 10' }] },
    ] },
  { key: 'green-hills', by: 'rustam.kuh', daysAgo: 11.1, photos: ['green-hills'], likes: 7, repostedBy: ['zarina.safar'],
    caption: 'Баҳор дар теппаҳо аввал меояд 🌿 #кӯҳ #баҳор',
    comments: [{ by: 'shahlo.gul', text: 'Он ҷо гулҳои худрӯй ҳастанд?', replies: [{ by: 'rustam.kuh', text: 'Пур! Дафъаи оянда сурат мегирам' }] }] },
  { key: 'waterfall', by: 'rustam.kuh', daysAgo: 23.6, photos: ['waterfall'], likes: 8, savedBy: ['zarina.safar'],
    caption: 'Садои шаршара беҳтарин мусиқӣ аст. #табиат #об',
    comments: [{ by: 'daler.musiqi', text: 'Инро сабт кун, ба трек илова мекунам 🎧', likes: 4 }, { by: 'somon.shahr', text: 'То он ҷо чанд соат роҳ аст?', replies: [{ by: 'rustam.kuh', text: 'Ду соат пиёда' }] }] },
  // Nigina
  { key: 'open-book', by: 'nigina.kitob', daysAgo: 1.4, photos: ['open-book'], likes: 7, savedBy: ['madina.choy'],
    caption: 'Имшаб танҳо як боб… хуб, се боб 📖 Шумо чӣ мехонед? #китоб',
    comments: [
      { by: 'madina.choy', text: 'Ҳамеша «як боб» мегӯӣ 😂', likes: 5 },
      { by: 'somon.shahr', text: 'Ҳуҷҷатҳои барномасозӣ. Ҳисоб мешавад?', likes: 6, replies: [{ by: 'nigina.kitob', text: 'Не! 😄', likes: 2 }] },
    ] },
  { key: 'sunset-trees', by: 'nigina.kitob', daysAgo: 9.7, photos: ['sunset-trees'], likes: 9, savedBy: ['shahlo.gul'], repostedBy: ['zarina.safar'],
    caption: 'Аз равзанаи китобхона чунин ғуруб намоён буд. #ғуруб #табиат',
    comments: [{ by: 'farhod.aks', text: 'Ранги осмон аҷоиб аст', likes: 1 }, { by: 'zarina.safar', text: 'Чунин китобхонаро ман ҳам мехоҳам' }] },
  { key: 'autumn-leaves', by: 'nigina.kitob', daysAgo: 26.3, photos: ['autumn-leaves'], likes: 6,
    caption: 'Баргҳои заррин зери по 🍂 #тирамоҳ',
    comments: [{ by: 'shahlo.gul', text: 'Якеашро дар китоб хушк кун', replies: [{ by: 'nigina.kitob', text: 'Аллакай даҳтоашро гузоштам 🙈', likes: 3 }] }] },
  // Farhod
  { key: 'camera', by: 'farhod.aks', daysAgo: 2.1, photos: ['camera'], likes: 8, savedBy: ['daler.musiqi'],
    caption: 'Камераи кӯҳна ҳанӯз кор мекунад. Плёнка сабрро ёд медиҳад 📷 #сурат',
    comments: [{ by: 'daler.musiqi', text: 'Дар рӯи пианино! Ду чизи дӯстдоштаам якҷоя', likes: 3 }, { by: 'zarina.safar', text: 'Суратҳояшро кай мебинем?', replies: [{ by: 'farhod.aks', text: 'Баъди як ҳафта, плёнка ҳанӯз тамом нашудааст' }] }] },
  { key: 'night-river', by: 'farhod.aks', daysAgo: 7.3, photos: ['night-river'], likes: 9, savedBy: ['somon.shahr', 'rustam.kuh'], repostedBy: ['somon.shahr'],
    caption: 'Шаб, дарё ва ҳашт сония нур. #шаҳр #шаб #сурат',
    comments: [{ by: 'somon.shahr', text: 'Бо штатив?', replies: [{ by: 'farhod.aks', text: 'Ҳа, бе он ҳама чиз хира мешавад' }] }, { by: 'jahongir.roh', text: 'Олӣ 🔥', likes: 1 }] },
  { key: 'road-sunset', by: 'farhod.aks', daysAgo: 16.5, photos: ['road-sunset'], likes: 7, repostedBy: ['jahongir.roh'],
    caption: 'Панҷ дақиқа дар болои пул истодам, то офтоб ба миёнаи роҳ расад. #ғуруб #роҳ',
    comments: [{ by: 'jahongir.roh', text: 'Ман шояд дар яке аз он мошинҳо будам 😁', likes: 7 }] },
  // Madina
  { key: 'tea', by: 'madina.choy', daysAgo: 0.5, photos: ['tea'], likes: 9, savedBy: ['nigina.kitob', 'malika.oshpaz'],
    caption: 'Чойи кабуд, гули зард ва субҳи ором 🍵 #чой #субҳ',
    comments: [
      { by: 'malika.oshpaz', text: 'Ба ин кулчаи гарм лозим аст!', likes: 4, replies: [{ by: 'madina.choy', text: 'Ту биёр, ман чой дам мекунам 🤝', likes: 3 }] },
      { by: 'nigina.kitob', text: 'Ман бо китоб меоям', likes: 2 },
    ] },
  { key: 'cafe', by: 'madina.choy', daysAgo: 12.4, photos: ['cafe'], likes: 6, savedBy: ['somon.shahr'],
    caption: 'Мизи дӯстдоштаам холӣ буд. Рӯз хуб сар шуд ☕ #қаҳва #субҳ',
    comments: [{ by: 'somon.shahr', text: 'Он ҷо интернет хуб аст? Барои кор мепурсам', replies: [{ by: 'madina.choy', text: 'Хуб, вале қаҳва беҳтар аст 😉', likes: 2 }] }] },
  { key: 'honey', by: 'madina.choy', daysAgo: 21.8, photos: ['honey'], likes: 5,
    caption: 'Асал ба ҷойи шакар. Кӣ розӣ аст? 🍯 #чой #хӯрок',
    comments: [{ by: 'malika.oshpaz', text: 'Ман розӣ!', likes: 1 }, { by: 'iskandar.sayr', text: 'Барс ҳам розӣ аст 🐶', likes: 5 }] },
  // Jahongir
  { key: 'old-cars', by: 'jahongir.roh', daysAgo: 3.2, photos: ['old-cars'], likes: 8, savedBy: ['farhod.aks'],
    caption: 'Чап ё рост? Ман интихоб карда наметавонам 🚗 #мошин',
    comments: [{ by: 'rustam.kuh', text: 'Рост', likes: 2 }, { by: 'farhod.aks', text: 'Девори зард 😄', likes: 5 }, { by: 'iskandar.sayr', text: 'Чап, албатта', replies: [{ by: 'jahongir.roh', text: 'Ҳисоб 1:1, кӯмак накардед!', likes: 3 }] }] },
  { key: 'roads', by: 'jahongir.roh', daysAgo: 10.6, photos: ['desert-road', 'mountain-road'], likes: 9, savedBy: ['zarina.safar', 'rustam.kuh'], repostedBy: ['rustam.kuh'],
    caption: 'Ду роҳ дар як сафар: аввал биёбон, баъд кӯҳ 🛣️ #роҳ #сафар #кӯҳ',
    comments: [{ by: 'rustam.kuh', text: 'Роҳи дуюмро мешиносам, гардишҳояш тез мебошанд', replies: [{ by: 'jahongir.roh', text: 'Ҳа, оҳиста рафтам' }] }, { by: 'zarina.safar', text: 'Рӯйхати мусиқии роҳро фирист!' }] },
  { key: 'cypress', by: 'jahongir.roh', daysAgo: 24.7, photos: ['cypress'], likes: 5,
    caption: 'Дар нимароҳ истодам, чунки чунин манзараро гузаштан мумкин нест. #роҳ #табиат',
    comments: [{ by: 'farhod.aks', text: 'Композитсияи тайёр 👌', likes: 1 }] },
  // Shahlo
  { key: 'violet', by: 'shahlo.gul', daysAgo: 1.1, photos: ['violet', 'red-blossom'], likes: 10, savedBy: ['malika.oshpaz', 'nigina.kitob'], repostedBy: ['malika.oshpaz'],
    caption: 'Баъди се моҳи нигоҳубин ниҳоят шукуфтанд 🌸 #гул #табиат',
    comments: [
      { by: 'malika.oshpaz', text: 'Азонам ҳамеша хушк мешаванд 😢 Сиррат чист?', likes: 2, replies: [{ by: 'shahlo.gul', text: 'Камтар об деҳ, бештар рӯшноӣ', likes: 4 }] },
      { by: 'nigina.kitob', text: 'Бунафш аз ҳама зебо!', likes: 1 },
    ] },
  { key: 'leaf', by: 'shahlo.gul', daysAgo: 13.9, photos: ['leaf'], likes: 6,
    caption: 'Офтоб аз паси барг. Чизи хурд, хурсандии калон 🍃 #табиат',
    comments: [{ by: 'madina.choy', text: 'Чӣ қадар ором', likes: 1 }] },
  { key: 'drops', by: 'shahlo.gul', daysAgo: 22.5, photos: ['drops'], likes: 7, savedBy: ['farhod.aks'],
    caption: 'Субҳ баъди борон 💧 #борон #табиат',
    comments: [{ by: 'farhod.aks', text: 'Макрои хуб! Бо телефон?', replies: [{ by: 'shahlo.gul', text: 'Бо телефон 🙃', likes: 3 }] }] },
  // Daler
  { key: 'concert', by: 'daler.musiqi', daysAgo: 1.8, photos: ['concert', 'stage'], likes: 11, savedBy: ['somon.shahr'], repostedBy: ['nigina.kitob', 'somon.shahr'],
    caption: 'Овозам гум шуд, вале меарзид! 🎤 #мусиқӣ #консерт',
    comments: [
      { by: 'somon.shahr', text: 'Беҳтарин шаби сол!', likes: 5, replies: [{ by: 'daler.musiqi', text: 'Чиптаи навбатиро ҳам гирифтам 😎', likes: 4 }] },
      { by: 'jahongir.roh', text: 'Ман дар роҳ мондам, то суруди охирин расидам 🤦', likes: 6 },
      { by: 'nigina.kitob', text: 'Рӯшноии саҳна чӣ зебост', likes: 1 },
    ] },
  { key: 'record', by: 'daler.musiqi', daysAgo: 14.6, photos: ['record'], likes: 6, savedBy: ['farhod.aks'],
    caption: 'Садои пластинка гарм аст, баҳс намекунам 🎶 #мусиқӣ',
    comments: [{ by: 'farhod.aks', text: 'Плёнка ва пластинка, мо аз як асрем', likes: 4 }] },
  { key: 'street-lights', by: 'daler.musiqi', daysAgo: 20.2, photos: ['street-lights'], likes: 8, savedBy: ['zarina.safar'],
    caption: 'Баъди машқ ҳамеша аз ҳамин кӯча мегузарам ✨ #шаҳр #шаб',
    comments: [{ by: 'zarina.safar', text: 'Ин чароғҳо! Маҳз барои пост', likes: 2 }, { by: 'somon.shahr', text: 'Пагоҳ ҳамон ҷо?', replies: [{ by: 'daler.musiqi', text: 'Соати 7' }] }] },
  // Malika
  { key: 'vegetables', by: 'malika.oshpaz', daysAgo: 0.6, photos: ['vegetables'], likes: 7, savedBy: ['madina.choy', 'shahlo.gul'],
    caption: 'Хӯриши имрӯза: пиёз, кабудӣ ва каме мурч. Дастур дар комментҳо 👇 #хӯрок #дастур',
    comments: [
      { by: 'malika.oshpaz', text: 'Пиёзро борик буред, 10 дақиқа дар сирко монед, баъд кабудӣ ва равған илова кунед', likes: 8 },
      { by: 'madina.choy', text: 'Имрӯз месозам!', replies: [{ by: 'malika.oshpaz', text: 'Суратро ҳатман гузор 😋', likes: 1 }] },
      { by: 'daler.musiqi', text: 'Ҳатто ман ин корро карда метавонам', likes: 5 },
    ] },
  { key: 'balcony', by: 'malika.oshpaz', daysAgo: 15.3, photos: ['balcony'], likes: 6, repostedBy: ['shahlo.gul'],
    caption: 'Наҳорӣ дар балкон. Як шоха кофист, то хона зинда шавад 🌿 #хона #субҳ',
    comments: [{ by: 'shahlo.gul', text: 'Ин шохаро ман додам! 😍', likes: 4 }] },
  { key: 'raspberry', by: 'malika.oshpaz', daysAgo: 27.1, photos: ['raspberry'], likes: 9, savedBy: ['iskandar.sayr'],
    caption: 'Чор дона монд, боқимондаро намедонам кӣ хӯрд 🤫 #хӯрок #мева',
    comments: [{ by: 'iskandar.sayr', text: 'Ман набудам', likes: 7, replies: [{ by: 'malika.oshpaz', text: 'Аҷиб, ман туро напурсидам 😂', likes: 9 }] }] },
  // Somon
  { key: 'rain', by: 'somon.shahr', daysAgo: 2.6, photos: ['rain'], likes: 7, savedBy: ['nigina.kitob'],
    caption: 'Борон, автобус ва як хатои код, ки дар роҳ ёфтам 🌧️ #борон #шаҳр',
    comments: [{ by: 'daler.musiqi', text: 'Хато дар куҷо буд?', replies: [{ by: 'somon.shahr', text: 'Як вергул 🤦', likes: 8 }] }, { by: 'nigina.kitob', text: 'Ҳавои китобхонӣ', likes: 2 }] },
  { key: 'bicycle', by: 'somon.shahr', daysAgo: 6.4, photos: ['bicycle'], likes: 8, repostedBy: ['iskandar.sayr'],
    caption: 'Кор тамом, компютер пӯшида, соҳил кушода 🚲 #шаҳр #об',
    comments: [{ by: 'iskandar.sayr', text: 'Рӯзи истироҳат якҷоя меравем?', likes: 1, replies: [{ by: 'somon.shahr', text: 'Розӣ!' }] }] },
  { key: 'tricycle', by: 'somon.shahr', daysAgo: 18.3, photos: ['tricycle'], likes: 6,
    caption: 'Нақлиёти аввалини ҳар барномасоз 😄 #шаҳр',
    comments: [{ by: 'jahongir.roh', text: 'Се чарх, сарфи сӯзишворӣ сифр. Мегирам!', likes: 6 }] },
  // Parvina: a private account. Only her followers may like and comment.
  { key: 'lake', by: 'parvina.subh', daysAgo: 1.6, photos: ['lake'], likes: 5, savedBy: ['zarina.safar'],
    caption: 'Кӯл пеш аз бедор шудани ҳама 🌅 #субҳ #табиат',
    comments: [{ by: 'zarina.safar', text: 'Ту боз соати 5 хестӣ? 😳', likes: 2, replies: [{ by: 'parvina.subh', text: 'Меарзид!', likes: 2 }] }, { by: 'shahlo.gul', text: 'Чӣ оромӣ', likes: 1 }] },
  { key: 'meadow', by: 'parvina.subh', daysAgo: 13.2, photos: ['meadow'], likes: 4,
    caption: 'Туман ба водӣ фуромад. #субҳ #табиат',
    comments: [{ by: 'nigina.kitob', text: 'Мисли афсона' }] },
  { key: 'morning', by: 'parvina.subh', daysAgo: 25.4, photos: ['morning'], likes: 4, savedBy: ['malika.oshpaz'],
    caption: 'Нури аввал дар боғ. #субҳ',
    comments: [{ by: 'madina.choy', text: 'Дафъаи оянда термоси чойро ман меорам', likes: 3 }] },
  // Iskandar
  { key: 'forest-river', by: 'iskandar.sayr', daysAgo: 0.9, photos: ['forest-river'], likes: 9, savedBy: ['rustam.kuh', 'shahlo.gul'], repostedBy: ['rustam.kuh'],
    caption: 'Барс аввал ба об даромад, баъд маро ҳам тар кард 🐾 #табиат #об',
    comments: [
      { by: 'malika.oshpaz', text: 'Барс дуруст мекунад 😂', likes: 5 },
      { by: 'rustam.kuh', text: 'Ин ҷойро ба рӯйхат навиштам', replies: [{ by: 'iskandar.sayr', text: 'Рӯзи якшанбе меравем' }] },
    ] },
  { key: 'field-rest', by: 'iskandar.sayr', daysAgo: 5.5, photos: ['field-rest'], likes: 8,
    caption: 'Нақшаи имрӯз: ҳеҷ кор 😌 #истироҳат #табиат',
    comments: [{ by: 'somon.shahr', text: 'Нақшаи беҳтарин', likes: 3 }, { by: 'zarina.safar', text: 'Барс куҷост?', replies: [{ by: 'iskandar.sayr', text: 'Пойафзоли дуюмамро мебурд, ба зӯр гирифтам 😅', likes: 7 }] }] },
  { key: 'pier', by: 'iskandar.sayr', daysAgo: 17.8, photos: ['pier'], likes: 7, savedBy: ['zarina.safar'],
    caption: 'То охири пул рафтем ва баргаштем. Даҳ бор. #баҳр #сайр',
    comments: [{ by: 'rustam.kuh', text: 'Инро машқ меноманд 💪', likes: 2 }] },
  // Reels. New posts stand at the end: the place of a post decides who likes it.
  { key: 'reel-sea', by: 'zarina.safar', daysAgo: 0.1, photos: [], video: 'reel-sea', likes: 11, savedBy: ['nigina.kitob', 'madina.choy'], repostedBy: ['shahlo.gul'],
    caption: 'Се шаҳр, як баҳр 🌊 Кадомашро интихоб мекунед? #сафар #баҳр #reels',
    comments: [
      { by: 'nigina.kitob', text: 'Дуюм! Он осиёбро дидед? 😍', likes: 4, replies: [{ by: 'zarina.safar', text: 'Аз наздик боз ҳам зеботар аст', likes: 2 }] },
      { by: 'jahongir.roh', text: 'Пули чӯбин то охир меравад?', likes: 1 },
    ] },
  { key: 'reel-snow', by: 'rustam.kuh', daysAgo: 0.4, photos: [], video: 'reel-snow', likes: 10, savedBy: ['iskandar.sayr', 'zarina.safar'], repostedBy: ['iskandar.sayr'],
    caption: 'Барфи аввал дар қулла ❄️ Садоро фаъол кунед! #кӯҳ #барф #reels',
    comments: [
      { by: 'iskandar.sayr', text: 'Барс аз барф метарсад, ман не 😄', likes: 5 },
      { by: 'madina.choy', text: 'Танҳо дидан хунук кард. Чой меорам ☕', likes: 6, replies: [{ by: 'rustam.kuh', text: 'Ду термос биёр!', likes: 3 }] },
    ] },
  { key: 'reel-concert', by: 'daler.musiqi', daysAgo: 0.7, photos: [], video: 'reel-concert', likes: 11, savedBy: ['somon.shahr'], repostedBy: ['somon.shahr', 'nigina.kitob'],
    caption: 'Шаш сония аз беҳтарин шаб 🎤🔥 #консерт #мусиқӣ #reels',
    comments: [
      { by: 'somon.shahr', text: 'Он дасти баланд дасти ман аст 🙋', likes: 8 },
      { by: 'farhod.aks', text: 'Рӯшноии саҳна 👌', likes: 1 },
    ] },
  { key: 'reel-tea', by: 'madina.choy', daysAgo: 1.2, photos: [], video: 'reel-tea', likes: 8, savedBy: ['malika.oshpaz'],
    caption: 'Чой, асал, оромӣ. Субҳ ҳамин тавр сар мешавад 🍵 #чой #субҳ #reels',
    comments: [
      { by: 'malika.oshpaz', text: 'Асалро аз куҷо мегирӣ?', likes: 1, replies: [{ by: 'madina.choy', text: 'Аз бобоям, вай занбӯр дорад 🐝', likes: 5 }] },
      { by: 'nigina.kitob', text: 'Се бор пайдарпай дидам', likes: 3 },
    ] },
  { key: 'reel-road', by: 'jahongir.roh', daysAgo: 1.9, photos: [], video: 'reel-road', likes: 9, savedBy: ['rustam.kuh'], repostedBy: ['farhod.aks'],
    caption: 'Биёбон, кӯҳ, ғуруб. 900 километр дар 7 сония 🛣️ #роҳ #сафар #reels',
    comments: [
      { by: 'farhod.aks', text: 'Кадри охирин аз пули ман аст! 😄', likes: 4, replies: [{ by: 'jahongir.roh', text: 'Медонам, даст афшондам 👋', likes: 6 }] },
      { by: 'zarina.safar', text: 'Дафъаи оянда ман дар пеш мешинам', likes: 2 },
    ] },
  { key: 'reel-garden', by: 'shahlo.gul', daysAgo: 2.4, photos: [], video: 'reel-garden', likes: 10, savedBy: ['malika.oshpaz', 'nigina.kitob'],
    caption: 'Боғчаи ман дар як дақиқаи хуб 🌸 #гул #табиат #reels',
    comments: [
      { by: 'malika.oshpaz', text: 'Баргҳо парвоз мекунанд, чӣ зебо!', likes: 2 },
      { by: 'madina.choy', text: 'Бунафш ҳанӯз ҳам дӯстдоштаи ман аст 💜', likes: 1 },
    ] },
  { key: 'reel-rain', by: 'somon.shahr', daysAgo: 3.1, photos: [], video: 'reel-rain', likes: 8, savedBy: ['nigina.kitob', 'daler.musiqi'],
    caption: 'Борон ва чароғҳои шаҳр. Беҳтарин садо барои код навиштан 🌧️ #борон #шаҳр #reels',
    comments: [
      { by: 'daler.musiqi', text: 'Ин садоро дар трек истифода мебарам!', likes: 4, replies: [{ by: 'somon.shahr', text: 'Номи маро ҳам навис 😎', likes: 3 }] },
      { by: 'jahongir.roh', text: 'Пагоҳ ҳам борон аст', likes: 1 },
    ] },
  { key: 'reel-forest', by: 'iskandar.sayr', daysAgo: 3.8, photos: [], video: 'reel-forest', likes: 9, savedBy: ['rustam.kuh'], repostedBy: ['rustam.kuh'],
    caption: 'Аз шаршара то теппа, Барс аз ман пештар расид 🐾 #табиат #сайр #reels',
    comments: [
      { by: 'rustam.kuh', text: 'Барсро роҳбари гурӯҳ мекунем', likes: 7 },
      { by: 'shahlo.gul', text: 'Ин сабзиро бинед! 🌿', likes: 1 },
    ] },
  { key: 'reel-evening', by: 'farhod.aks', daysAgo: 4.6, photos: [], video: 'reel-evening', likes: 10, savedBy: ['zarina.safar', 'somon.shahr'], repostedBy: ['zarina.safar'],
    caption: 'Аз ғуруб то шаб: як бегоҳи суратгир 🌇 #ғуруб #шаб #reels',
    comments: [
      { by: 'nigina.kitob', text: 'Дарахтҳо мисли наққошӣ', likes: 2 },
      { by: 'rustam.kuh', text: 'Соати чанд сар кардӣ?', replies: [{ by: 'farhod.aks', text: 'Соати 6, то 10 нарафтам', likes: 1 }] },
    ] },
  { key: 'reel-kitchen', by: 'malika.oshpaz', daysAgo: 5.7, photos: [], video: 'reel-kitchen', likes: 9, savedBy: ['madina.choy', 'shahlo.gul'],
    caption: 'Аз бозор то миз: сабзавот, мева ва як гулдон 🥗 #хӯрок #хона #reels',
    comments: [
      { by: 'daler.musiqi', text: 'Гурусна шудам 😩', likes: 6, replies: [{ by: 'malika.oshpaz', text: 'Биё, барои ҳама мерасад!', likes: 4 }] },
      { by: 'iskandar.sayr', text: 'Малинаро ман нахӯрдаам 🤫', likes: 8 },
    ] },
];
