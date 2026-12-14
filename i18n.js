// الترجمة واللغة: عربي (افتراضي) وإنجليزي، والاختيار محفوظ في المتصفح.
(function () {
  var DICT = {
    ar: {
      'app.title': 'skreen',
      'app.sub': 'أوفلاين · الفيديو بيتعالج على جهازك',
      'pick.cta': 'اختار فيديو',
      'pick.hint': 'mp4 أو mov من معرض الموبايل',
      'meta.none': 'لسه مفيش فيديو',
      'lbl.quality': 'الجودة',
      'lbl.model': 'الموديل',
      'model.people': 'أشخاص',
      'model.objects': 'أشياء وحيوانات',
      'model.note': 'موديل الأشياء أبطأ حوالي ٥ مرات وأضعف شوية في الشعر، استخدمه للحيوانات والأغراض.',
      'model.busy': 'استنى الرندر يخلص الأول.',
      'model.statPeople': 'موديل الأشخاص جاهز.',
      'model.statObjects': 'موديل الأشياء والحيوانات جاهز — أبطأ من موديل الأشخاص.',
      'log.model': 'الموديل: {m}',
      'log.objectsSlow': 'موديل الأشياء والحيوانات أبطأ من موديل الأشخاص حوالي 5 مرات — الوقت المتوقع أطول.',
      'diag.yes': 'أيوه',
      'diag.no': 'لأ',
      'log.diag': 'تشخيص: wasm SIMD={simd} · SharedArrayBuffer={sab} · كور={cores} · threads={th} · ORT={ver} · إدخال {w}x{h} · نسبة {r}',
      'stat.saving': 'بحفظ {name}… {p}%',
      'stat.saved': 'اتحفظ في التنزيلات: {name}',
      'stat.saveFail': 'الحفظ فشل: {msg}',
      'save.short': 'الملف ناقص ({got} من {want} بايت)',
      'btn.resume': 'كمّل من الفريم {i}',
      'btn.restart': 'من الأول',
      'stat.paused': 'وقف عند الفريم {i} من {n} — الشغل محفوظ.',
      'note.pause': 'الاستكمال شغّال طول ما الصفحة مفتوحة. لو قفلت التطبيق أو عملت ريفريش، التقدم بيضيع.',
      'log.resumed': 'بكمّل من الفريم {i} من {n}.',
      'log.discarded': 'الشغل الموقف اتشال، الرندر هيبدأ من الأول.',
      'q.low': 'منخفضة · 480',
      'q.med': 'متوسطة · 720',
      'q.high': 'عالية · 1080',
      'q.higher': 'أعلى · 1440',
      'q.max': 'أقصى · 1920',
      'lbl.frames': 'الفريمات',
      'opt.fast': 'سريع',
      'opt.balanced': 'متوازن',
      'opt.precise': 'أدق',
      'opt.all': 'كل الفريمات',
      'opt.half': 'نص الفريمات',
      'lbl.alpha': 'فيديو بخلفية شفافة + تسلسل صور',
      'cap.cutout': 'الشخصية لوحدها',
      'cap.matte': 'الماسك',
      'result.title': 'النتيجة',
      'log.title': 'سجل التشغيل',
      'btn.run': 'ابدأ الرندر',
      'btn.rerun': 'أعد الرندر',
      'btn.stop': 'وقف',
      'stat.ready': 'جاهز',
      'unit.sec': 'ث',
      'out.green': 'الشخصية على خلفية خضراء — يتركب في أي برنامج مونتاج (كروما كي)',
      'out.matte': 'الماسك أبيض/أسود — للمراجعة أو التركيب اليدوي',
      'out.alpha': 'فيديو بخلفية شفافة حقيقية — WebM/VP9 (كروم وبرامج كتير)',
      'out.zip': 'تسلسل PNG بخلفية شفافة — {n} فريم',
      'out.still': 'فريم واحد PNG بخلفية شفافة — لفحص الحدود',
      'stat.opening': 'بفتح الفيديو…',
      'stat.loading': 'بحمّل الموديل…',
      'stat.collecting': 'بلمّ الملفات…',
      'stat.recording': 'تسجيل الشفاف {i}/{n}…',
      'stat.progress': 'فريم {i}/{n} · {m} · {fps} ف/ث · باقي ~{eta}\nاستنتاج {inf}ms · فك {dec}ms · ترميز {enc}ms',
      'stat.done': 'خلص. {n} فريم في {s} ث · {fps} ف/ث',
      'stat.failed': 'فشل: {msg}',
      'log.loaded': 'الموديل اتحمّل في {s} ث · threads={th} simd={simd}',
      'log.encodeError': 'خطأ ترميز: {msg}',
      'log.alphaEncodeError': 'خطأ ترميز alpha: {msg}',
      'log.webcodecs': 'فك بـ WebCodecs: {codec} · {w}×{h} · {fps} ف/ث · {n} فريم · دوران {rot}°',
      'log.mp4fail': 'فك MP4 فشل ({msg}) — هرجع لطريقة الـ seek.',
      'log.seek': 'قراءة الفريمات: seek (أبطأ).',
      'log.sizes': 'خرج {ow}×{oh} @{fps} ف/ث · موديل {mw}×{mh} · داخلي {lr} · ratio {r} · {n} فريم',
      'log.alphaUnsupported': 'ترميز alpha المباشر (VideoEncoder) مش مدعوم هنا، فالفيديو الشفاف بيتسجل بـ MediaRecorder من كانفس — نفس النتيجة.',
      'log.outputs': 'الخرج: {list}',
      'log.cancelled': 'اتوقف.',
      'log.sourceEnded': 'خلصت فريمات المصدر عند الفريم {i}.',
      'log.pngStopped': 'وقفت تسلسل PNG: عدّى 400MB.',
      'log.alphaWebm': 'WebM شفاف: {mb}MB · {mime} · انحراف التوقيت {d}s',
      'log.alphaFailed': 'الفيديو الشفاف فشل: {msg}',
      'log.failed': 'فشل: {msg}',
      'log.read': 'اتقرأ: {w}×{h} · {dur} ث',
      'log.ready': 'جاهز. الموديل مش محمّل لسه.',
      'edit.title': 'غرفة التعديل',
      'edit.hint': 'التعديل بيشتغل على الماسك المحفوظ، من غير ما يعيد الموديل.',
      'edit.feather': 'تنعيم الحواف',
      'edit.choke': 'توسيع / تقليص الماسك',
      'edit.spill': 'إزالة الأخضر من الحواف',
      'edit.specks': 'تنظيف النقط',
      'edit.bg': 'لون الخلفية',
      'edit.bg.green': 'أخضر',
      'edit.bg.blue': 'أزرق',
      'edit.bg.black': 'أسود',
      'edit.in': 'قص من (ث)',
      'edit.out': 'إلى (ث)',
      'edit.apply': 'طبّق على الفيديو',
      'edit.applying': 'بطبّق التعديل…',
      'edit.preparing': 'بحضّر المعاينة…',
      'edit.done': 'خلص التعديل',
      'edit.noedit': 'لسه مفيش ماسك محفوظ — اعمل رندر الأول.',
      'out.edited': 'نسخة معدّلة على {bg}',
      'tab.result': 'النتيجة',
      'tab.quality': 'الجودة',
      'tab.edit': 'التعديل',
      'tab.emptyResult': 'لسه مفيش نتيجة — اختار فيديو ودوس «ابدأ الرندر».',
      'tab.emptyEdit': 'غرفة التعديل بتفتح بعد أول رندر.',
      'stage.change': 'غيّر الفيديو',
      'stat.starting': 'بدأت…',
      'stat.busy': 'لسه بيشتغل…',
      'stat.nofile': 'مفيش فيديو محمّل — اختار فيديو الأول.',
      'btn.wait': 'مستني الفيديو يجهز',
      'btn.failed': 'الفيديو مش مقروء',
      'stat.waitVideo': 'مستني الفيديو يجهز…',
      'stat.videoFail': 'الفيديو ده مش بيتقرأ — جرّب ملف mp4 تاني.',
      'log.audioFound': 'الصوت: {ch} قناة · {sr} هرتز · {d} ث',
      'log.audioMuxed': 'اتحط {n} بلوك صوت في الملف.',
      'log.noAudio': 'المقطع مفيهوش صوت — الملفات هتطلع من غير صوت.',
      'log.audioFail': 'ترميز الصوت فشل: {msg}',
      'edit.brushOff': 'من غير فرشاة',
      'edit.brushAdd': 'أضيف للماسك',
      'edit.brushDel': 'أشيل من الماسك',
      'edit.brushSize': 'حجم الفرشاة',
      'edit.brushApply': 'طبّق المسحة على الفريمات الجاية',
      'edit.brushHint': 'ارسم بإيدك على الصورة، وبعدين طبّق.',
      'edit.brushDone': 'المسحة اتطبّقت على {n} فريم.',
      'edit.brushNone': 'مفيش مسحة — ارسم الأول.',
      'lang.button': 'EN',
    },
    en: {
      'app.title': 'skreen',
      'app.sub': 'Offline · your video stays on your device',
      'pick.cta': 'Choose a video',
      'pick.hint': 'mp4 or mov from your phone',
      'meta.none': 'No video yet',
      'lbl.quality': 'Quality',
      'lbl.model': 'Model',
      'model.people': 'People',
      'model.objects': 'Objects & animals',
      'model.note': 'The object model is about 5x slower and a bit softer on hair. Use it for animals and things.',
      'model.busy': 'Wait for the render to finish first.',
      'model.statPeople': 'People model ready.',
      'model.statObjects': 'Objects & animals model ready — slower than the people model.',
      'log.model': 'Model: {m}',
      'log.objectsSlow': 'The objects & animals model is about 5x slower than the people model — expect a longer render.',
      'diag.yes': 'yes',
      'diag.no': 'no',
      'log.diag': 'Diagnostics: wasm SIMD={simd} · SharedArrayBuffer={sab} · cores={cores} · threads={th} · ORT={ver} · input {w}x{h} · ratio {r}',
      'stat.saving': 'Saving {name}… {p}%',
      'stat.saved': 'Saved to Downloads: {name}',
      'stat.saveFail': 'Saving failed: {msg}',
      'save.short': 'the file came out short ({got} of {want} bytes)',
      'btn.resume': 'Resume from frame {i}',
      'btn.restart': 'From the start',
      'stat.paused': 'Stopped at frame {i} of {n} — the work is kept.',
      'note.pause': 'Resume works while this page stays open. Close the app or reload and the progress is lost.',
      'log.resumed': 'Resuming from frame {i} of {n}.',
      'log.discarded': 'The stopped render was discarded, the next one starts from the beginning.',
      'q.low': 'Low · 480',
      'q.med': 'Medium · 720',
      'q.high': 'High · 1080',
      'q.higher': 'Higher · 1440',
      'q.max': 'Max · 1920',
      'lbl.frames': 'Frames',
      'opt.fast': 'Fast',
      'opt.balanced': 'Balanced',
      'opt.precise': 'Precise',
      'opt.all': 'All frames',
      'opt.half': 'Half the frames',
      'lbl.alpha': 'Transparent video + image sequence',
      'cap.cutout': 'Cutout',
      'cap.matte': 'Matte',
      'result.title': 'Result',
      'log.title': 'Log',
      'btn.run': 'Start render',
      'btn.rerun': 'Render again',
      'btn.stop': 'Stop',
      'stat.ready': 'Ready',
      'unit.sec': 's',
      'out.green': 'Person on green — keys in any editor',
      'out.matte': 'Black and white matte — for checking or manual compositing',
      'out.alpha': 'True transparent video — WebM/VP9 (Chrome and many editors)',
      'out.zip': 'Transparent PNG sequence — {n} frames',
      'out.still': 'One transparent PNG frame — for checking edges',
      'stat.opening': 'Opening the video…',
      'stat.loading': 'Loading the model…',
      'stat.collecting': 'Finishing the files…',
      'stat.recording': 'Recording transparency {i}/{n}…',
      'stat.progress': 'Frame {i}/{n} · {m} · {fps} fps · ~{eta} left\nInference {inf}ms · decode {dec}ms · encode {enc}ms',
      'stat.done': 'Done. {n} frames in {s}s · {fps} fps',
      'stat.failed': 'Failed: {msg}',
      'log.loaded': 'Model loaded in {s}s · threads={th} simd={simd}',
      'log.encodeError': 'Encoder error: {msg}',
      'log.alphaEncodeError': 'Alpha encoder error: {msg}',
      'log.webcodecs': 'Decoded with WebCodecs: {codec} · {w}×{h} · {fps} fps · {n} frames · rotation {rot}°',
      'log.mp4fail': 'MP4 decode failed ({msg}) — falling back to seeking.',
      'log.seek': 'Reading frames by seeking (slower).',
      'log.sizes': 'Output {ow}×{oh} @{fps} fps · model {mw}×{mh} · internal {lr} · ratio {r} · {n} frames',
      'log.alphaUnsupported': 'Direct alpha encoding (VideoEncoder) is not supported here, so the transparent video is recorded with MediaRecorder from a canvas — same result.',
      'log.outputs': 'Outputs: {list}',
      'log.cancelled': 'Stopped.',
      'log.sourceEnded': 'The source ran out of frames at frame {i}.',
      'log.pngStopped': 'PNG sequence stopped: it passed 400MB.',
      'log.alphaWebm': 'Transparent WebM: {mb}MB · {mime} · timing drift {d}s',
      'log.alphaFailed': 'Transparent video failed: {msg}',
      'log.failed': 'Failed: {msg}',
      'log.read': 'Loaded: {w}×{h} · {dur}s',
      'log.ready': 'Ready. The model is not loaded yet.',
      'edit.title': 'Edit room',
      'edit.hint': 'Edits run on the saved matte, without loading the model again.',
      'edit.feather': 'Edge feather',
      'edit.choke': 'Matte grow / shrink',
      'edit.spill': 'Green spill removal',
      'edit.specks': 'Despeckle',
      'edit.bg': 'Background colour',
      'edit.bg.green': 'Green',
      'edit.bg.blue': 'Blue',
      'edit.bg.black': 'Black',
      'edit.in': 'Trim from (s)',
      'edit.out': 'To (s)',
      'edit.apply': 'Apply to the video',
      'edit.applying': 'Applying the edit…',
      'edit.preparing': 'Preparing the preview…',
      'edit.done': 'Edit done',
      'edit.noedit': 'No saved matte yet. Render first.',
      'out.edited': 'Edited copy on {bg}',
      'tab.result': 'Result',
      'tab.quality': 'Quality',
      'tab.edit': 'Edit',
      'tab.emptyResult': 'No result yet. Pick a video and press Start render.',
      'tab.emptyEdit': 'The edit room opens after the first render.',
      'stage.change': 'Change video',
      'stat.starting': 'Starting…',
      'stat.busy': 'Still running…',
      'stat.nofile': 'No video loaded. Pick one first.',
      'btn.wait': 'Waiting for the video',
      'btn.failed': "Video can't be read",
      'stat.waitVideo': 'Waiting for the video to load…',
      'stat.videoFail': "This video can't be read. Try another mp4.",
      'log.audioFound': 'Audio: {ch} ch · {sr} Hz · {d} s',
      'log.audioMuxed': 'Muxed {n} audio blocks into the file.',
      'log.noAudio': 'This clip has no audio. The files will be silent.',
      'log.audioFail': 'Audio encoding failed: {msg}',
      'edit.brushOff': 'No brush',
      'edit.brushAdd': 'Add to matte',
      'edit.brushDel': 'Remove from matte',
      'edit.brushSize': 'Brush size',
      'edit.brushApply': 'Apply the stroke to the following frames',
      'edit.brushHint': 'Draw with your finger on the image, then apply.',
      'edit.brushDone': 'Stroke applied to {n} frames.',
      'edit.brushNone': 'Nothing painted yet.',
      'lang.button': 'عربي',
    }
  };

  var KEY = 'kk-matte-lang';

  function stored() {
    try {
      var v = localStorage.getItem(KEY);
      return v === 'en' ? 'en' : 'ar';
    } catch (e) { return 'ar'; }
  }

  window.__lang = stored();

  window.t = function (key, vars) {
    var table = DICT[window.__lang] || DICT.ar;
    var s = table[key];
    if (s === undefined) s = DICT.ar[key];
    if (s === undefined) return key;
    if (vars) {
      s = s.replace(/\{(\w+)\}/g, function (m, k) {
        return vars[k] === undefined ? m : String(vars[k]);
      });
    }
    return s;
  };

  window.applyLang = function (lang) {
    window.__lang = lang === 'en' ? 'en' : 'ar';
    try { localStorage.setItem(KEY, window.__lang); } catch (e) { }
    var html = document.documentElement;
    html.lang = window.__lang;
    html.dir = window.__lang === 'ar' ? 'rtl' : 'ltr';
    document.title = window.t('app.title');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = window.t(nodes[i].getAttribute('data-i18n'));
    }
    var btn = document.getElementById('langBtn');
    if (btn) {
      btn.textContent = window.t('lang.button');
      btn.setAttribute('aria-label', window.__lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية');
    }
    if (typeof window.__onLangChange === 'function') window.__onLangChange();
  };

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('langBtn');
    if (btn) {
      btn.addEventListener('click', function () {
        window.applyLang(window.__lang === 'ar' ? 'en' : 'ar');
      });
    }
    window.applyLang(window.__lang);
  });
})();
