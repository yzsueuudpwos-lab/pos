/* 宇智速共用許願池（Firebase taipei-help-2026 / Firestore wishes） */
(function () {
  var FB_CONFIG = {
    apiKey: "AIzaSyA1crUAoFHXy0S2WAGe1cOjyAs2CtcQtns",
    authDomain: "taipei-help-2026.firebaseapp.com",
    projectId: "taipei-help-2026",
    storageBucket: "taipei-help-2026.firebasestorage.app",
    messagingSenderId: "291934584307",
    appId: "1:291934584307:web:3f46dabad3ba16a29f6686"
  };
  var LINE_URL = "https://lin.ee/sp7xKD6";
  var dbPromise = null;

  function getDb() {
    if (!dbPromise) {
      dbPromise = Promise.all([
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js")
      ]).then(function (mods) {
        var appMod = mods[0], fsMod = mods[1];
        var existing = appMod.getApps().find(function (a) { return a.name === "yzsu-shared-wish"; });
        var app = existing || appMod.initializeApp(FB_CONFIG, "yzsu-shared-wish");
        return { db: fsMod.getFirestore(app), fs: fsMod };
      }).catch(function (err) {
        dbPromise = null;
        throw err;
      });
    }
    return dbPromise;
  }

  async function submitWish(opts) {
    var wishText = String((opts && opts.wish) || "").trim();
    if (!wishText) throw new Error("請先填寫想許願的內容或建議");
    if (wishText.length > 1000) wishText = wishText.slice(0, 1000);
    var contact = String((opts && opts.contact) || "").trim().slice(0, 120);
    var site = String((opts && opts.site) || document.title || "宇智速網站").trim();
    var siteUrl = String((opts && opts.siteUrl) || window.location.href);
    var category = (opts && opts.category) === 'collab' ? 'collab' : 'wish';
    var ctx = await getDb();
    var payload = {
      site: site,
      siteUrl: siteUrl,
      wish: wishText,
      contact: contact,
      category: category,
      isPublic: false,
      createdAt: ctx.fs.serverTimestamp()
    };
    return ctx.fs.addDoc(ctx.fs.collection(ctx.db, "wishes"), payload);
  }

  async function loadPublicWishes(siteFilter) {
    var ctx = await getDb();
    var q = ctx.fs.query(
      ctx.fs.collection(ctx.db, "wishes"),
      ctx.fs.where("isPublic", "==", true)
    );
    var snap = await ctx.fs.getDocs(q);
    var rows = [];
    snap.forEach(function (doc) {
      var d = doc.data() || {};
      if (siteFilter && d.site !== siteFilter) return;
      var ts = d.createdAt && typeof d.createdAt.toMillis === "function" ? d.createdAt.toMillis() : 0;
      rows.push({
        id: doc.id,
        site: d.site || "",
        wish: d.wish || "",
        reply: d.reply || "",
        createdAtMs: ts
      });
    });
    rows.sort(function (a, b) { return b.createdAtMs - a.createdAtMs; });
    return rows;
  }

  window.YZSU_SHARED_WISH = {
    LINE_URL: LINE_URL,
    submitWish: submitWish,
    loadPublicWishes: loadPublicWishes
  };
})();
