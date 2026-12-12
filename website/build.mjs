import { writeFileSync } from "node:fs";
import { cover, halo, landscape } from "./art.mjs";
const write = (file, data) =>
  writeFileSync(new URL("./public/" + file, import.meta.url), data);
write("cover.svg", cover);
write("halo.svg", halo);
write("landscape.svg", landscape());
const shapes = {
  arrow: "M20 12H4M11 5L4 12L11 19",
  globe:
    "M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M2 12H22M12 2Q3 12 12 22Q21 12 12 2",
  user: "M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4 21V19Q4 14 12 14T20 19V21",
  book: "M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21",
  calendar: "M3 5H21V21H3ZM7 3V7M17 3V7M3 10H21M9 15L11 17L15 13",
  award:
    "M19 9a7 7 0 1 1-14 0a7 7 0 1 1 14 0 M8 15L7 22L12 19L17 22L16 15M9 9L11 11L15 7",
  chart: "M3 3V21H22M8 16V13M13 16V10M18 16V6",
  menu: "M3 6H21M3 12H21M3 18H21",
  plus: "M12 4V20M4 12H20",
  down: "M5 9L12 16L19 9",
};
const icon = (name) =>
  `<svg class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${shapes[name]}"/></svg>`;
for (const lang of ["ar", "en"]) {
  const ar = lang === "ar";
  const t = (a, b) => (ar ? a : b);
  const home = t("index.html", "en.html");
  const name = t("أكاديمية يُسر", "Yusr Academy");
  const title = name + t(" لتعليم القرآن الكريم", " for Quran Learning");
  const url = "https://yusracademy.com/";
  const portal = "https://app.yusracademy.com/" + lang;
  const facebook = "https://www.facebook.com/YusrQuran";
  const description = t(
    "احفظ القرآن الكريم وأتقن تلاوته في حلقات أسبوعية مجانية عبر الإنترنت، بإشراف معلّمين مؤهّلين ومتابعة مستمرة لتقدّمك.",
    "Memorize the Quran and refine your recitation in free weekly online circles with qualified teachers and personal progress tracking.",
  );
  const brand = `<a class="brand" href="#home"><img src="mark.svg" alt="" width="50" height="50">${name}</a>`;
  const links = [
    ["home", t("الرئيسية", "Home")],
    ["about", t("عن الأكاديمية", "About")],
    ["study", t("منهجنا", "Learning")],
    ["plan", t("خطة الحفظ", "Planner")],
    ["faq", t("الأسئلة الشائعة", "FAQ")],
    ["contact", t("تواصل معنا", "Contact")],
  ];
  const nav = links
    .map(([id, label]) => `<a href="#${id}">${label}</a>`)
    .join("");
  const join = `<a class="btn gold" href="${portal}/register">${t("سجّل الآن", "Apply now")}${icon("arrow")}</a>`;
  const features = [
    ["calendar", t("حلقات أسبوعية", "Weekly circles")],
    ["award", t("معلّمون مؤهّلون", "Qualified teachers")],
    ["chart", t("متابعة فردية", "Personal feedback")],
    ["globe", t("مجانية بالكامل", "Free to join")],
  ];
  const study = [
    [
      "book",
      t("الحفظ", "Memorization"),
      t(
        "استمع إلى الآيات المقرّرة، ثم قسّمها إلى مقاطع قصيرة. كرّر كل مقطع من الذاكرة قبل أن تصله بما قبله.",
        "Listen to the assigned verses and divide them into short passages. Recite each from memory before joining it to the previous one.",
      ),
    ],
    [
      "award",
      t("التلاوة والتجويد", "Recitation and tajweed"),
      t(
        "سمّع ما حفظت في حلقتك الأسبوعية. استمع إلى تصحيح المعلّم وكرّر مواضع الخطأ لتضبط المخارج والأحكام.",
        "Recite from memory in your weekly circle. Repeat difficult passages with your teacher’s guidance on pronunciation and tajweed.",
      ),
    ],
    [
      "chart",
      t("المراجعة", "Revision"),
      t(
        "ارجع إلى ملاحظات المعلّم في حسابك وحدّد المواضع التي تحتاج إلى تثبيت. اجمع بين مراجعة القديم وتسميع الجديد.",
        "Use the feedback in your account to find passages that need attention. Revisit earlier verses alongside each new assignment.",
      ),
    ],
  ];
  const steps = [
    [
      t("قدّم طلبك", "Send your application"),
      t(
        "أنشئ حسابك وأكمل بيانات التسجيل.",
        "Create an account and complete the registration form.",
      ),
    ],
    [
      t("انضم إلى حلقة", "Join a circle"),
      t(
        "يراجع الفريق طلبك ويختار لك مجموعة مناسبة بعد القبول.",
        "The team reviews your application and places you in a suitable group on acceptance.",
      ),
    ],
    [
      t("ابدأ التسميع", "Start reciting"),
      t(
        "حضّر وردك واحضر حلقتك وتابع ملاحظات معلّمك.",
        "Prepare your verses, attend your circle and review your teacher’s feedback.",
      ),
    ],
  ];
  const faq = [
    [
      t("هل هناك رسوم للاشتراك؟", "Is there a tuition fee?"),
      t(
        "الدراسة في أكاديمية يُسر مجانية لجميع الطلاب.",
        "All students can study at Yusr Academy free of charge.",
      ),
    ],
    [
      t("كيف أحضر حلقات التسميع؟", "How do I attend a circle?"),
      t(
        "تُعقد الحلقات أسبوعيًا عبر الإنترنت. بعد قبول طلبك، ادخل إلى حسابك لمعرفة مجموعتك وموعد حلقتك.",
        "Circles meet online each week. Once accepted, sign in to see your group and session schedule.",
      ),
    ],
    [
      t(
        "هل يمكنني التسجيل إذا كان باب القبول مغلقًا؟",
        "What if enrollment is closed?",
      ),
      t(
        "تعرض صفحة التسجيل حالة القبول الحالية. إذا ظهرت قائمة انتظار، يمكنك الانضمام إليها. تابع صفحتنا على فيسبوك لمعرفة أخبار القبول.",
        "The registration page shows current availability. Join the waiting list if offered, or check our Facebook page for updates.",
      ),
    ],
    [
      t("أين أجد تقييمي بعد الحلقة؟", "Where can I see my feedback?"),
      t(
        "سجّل الدخول إلى منصة الطالب لمتابعة ما حفظته وما راجعته والاطّلاع على تقييماتك.",
        "Sign in to the student portal to view your memorization, revision and assessments.",
      ),
    ],
  ];
  write(
    home,
    `<!doctype html>
<html lang="${lang}" dir="${t("rtl", "ltr")}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<meta name="theme-color" content="#061f26">
<link rel="canonical" href="${url}${t("", "en.html")}">
<link rel="alternate" hreflang="ar" href="${url}"><link rel="alternate" hreflang="en" href="${url}en.html">
<link rel="icon" href="mark.svg"><link rel="preload" href="Amiri-Bold.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="site.css"><script defer src="site.js"></script>
</head>
<body id="home">
<div class="night">
<canvas aria-hidden="true"></canvas>
<header class="wrap">${brand}
<button class="toggle" aria-controls="links" aria-expanded="false" aria-label="${t("القائمة", "Menu")}">${icon("menu")}</button>
<nav id="links">${nav}</nav>
<div class="tools"><a class="language" lang="${t("en", "ar")}" href="${t("en.html", "index.html")}">${icon("globe")}${t("English", "العربية")}</a>
<a class="login" href="${portal}/login">${icon("user")}${t("تسجيل الدخول", "Sign in")}</a></div>
</header>
<div class="hero wrap">
<div class="copy">
<div class="eyebrow">${t("تعلّم القرآن عن بُعد", "Online Quran education")}</div>
<h1>${name}<span>${t("لتعليم القرآن الكريم", "for Quran Learning")}</span></h1>
<p>${description}</p>
<div class="actions">${join}<a class="btn outline" href="#about">${t("اكتشف الأكاديمية", "Explore Yusr")}${icon("down")}</a></div>
</div>
<div class="scene" aria-hidden="true">
<div class="halo"></div>
<div class="float"><div class="mushaf">
<div class="back"></div><div class="spine"></div><div class="pages"></div><div class="bottom"></div><div class="top"></div><div class="ribbon"></div>
<div class="front" lang="ar" dir="rtl">القرآن<br>الكريم</div>
</div></div></div>
</div>
<div class="features wrap">${features.map(([symbol, text]) => `<div>${icon(symbol)}${text}</div>`).join("")}</div>
</div>
<main>
<section id="about" class="wrap split">
<div><div class="eyebrow">${links[1][1]}</div><h2>${t("صحبةٌ تعينك على الحفظ", "A circle to learn with")}</h2><p>${t("في يُسر، تلتقي كل أسبوع بمعلّمك وزملائك في حلقة عبر الإنترنت. وبين لقاء وآخر، تجد في حسابك ورد الحفظ والمراجعة وملاحظات تساعدك على الاستعداد للحلقة التالية.", "Each week at Yusr you meet your teacher and fellow students online. Between circles, your account brings together memorization assignments, revision and feedback to help you prepare.")}</p></div>
<blockquote><span dir="rtl" lang="ar">وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ</span>${t("", "And We have certainly made the Quran easy to remember. Is there anyone who will take heed?")}<cite>${t("سورة القمر، الآية ١٧", "Surah Al-Qamar, 54:17")}</cite></blockquote>
</section>
<section id="study" class="tint"><div class="wrap"><div class="eyebrow">${links[2][1]}</div><h2>${t("كيف تتعلّم في يُسر؟", "How you learn at Yusr")}</h2>
<div class="columns">${study.map(([symbol, label, text]) => `<article>${icon(symbol)}<h3>${label}</h3><p>${text}</p></article>`).join("")}</div></div></section>
<section class="wrap split" id="plan"><div><div class="eyebrow">${links[3][1]}</div><h2>${t("خطّط لوردك الأسبوعي", "Plan your week")}</h2><p>${t("اختر عدد الأسطر وأيام الحفظ لتقدير ما يمكنك إنجازه في أربعة أسابيع. خصّص بقية الأيام للمراجعة، وعدّل الخطة مع معلّمك.", "Choose how many lines to learn and how often. Set aside the remaining days for revision and adjust this four-week estimate with your teacher.")}</p></div>
<div class="calculator">
${[
  [t("أسطر في اليوم", "Lines per day"), 15, 3],
  [t("أيام الحفظ أسبوعيًا", "Study days per week"), 6, 5],
]
  .map(
    ([label, max, val], i) =>
      `<label>${label}<b></b><input type="range" min="1" max="${max}" value="${val}" id="range${i}"></label>`,
  )
  .join("")}
<output for="range0 range1" aria-live="polite"></output><small>${t("تقدير على أساس ١٥ سطرًا في الصفحة", "Estimate based on 15 lines per page")}</small></div></section>
<section class="steps"><div class="wrap"><h2>${t("كيف تنضم إلينا؟", "How to join")}</h2><ol class="columns">${steps.map(([label, text], i) => `<li><strong>0${i + 1}</strong><h3>${label}</h3><p>${text}</p></li>`).join("")}</ol>${join}</div></section>
<section id="faq" class="wrap split"><h2>${links[4][1]}</h2><div>${faq.map(([q, a]) => `<details><summary>${q}${icon("plus")}</summary><p>${a}</p></details>`).join("")}</div></section>
</main>
<footer id="contact"><div class="wrap">
<div class="contact"><div><h2>${links[5][1]}</h2><p>${t("للاستفسار عن التسجيل والحلقات، راسلنا على فيسبوك.", "Message us on Facebook about registration or weekly circles.")}</p></div><a class="btn outline" href="${facebook}">${t("صفحتنا على فيسبوك", "Find us on Facebook")}${icon("arrow")}</a></div>
<div class="base">${brand}<a href="${portal}/login">${t("تسجيل الدخول", "Sign in")}</a><a href="#home">${t("العودة للأعلى", "Back to top")} ↑</a></div></div></footer>
</body></html>`,
  );
}
