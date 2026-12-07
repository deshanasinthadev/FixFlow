const translated = {
  category: ['What type of device is it? Choose laptop, desktop, phone, tablet or other.', 'උපාංගයේ වර්ගය කුමක්ද? Laptop, desktop, phone, tablet හෝ other තෝරන්න.', 'Device type eka mokakda? Laptop, desktop, phone, tablet hari other kiyanna.'],
  identity: ['What are the device brand and model?', 'උපාංගයේ වෙළඳ නාමය සහ මාදිලිය කුමක්ද?', 'Device eke brand eka saha model eka mokakda?'],
  symptoms: ['Describe the problem and when it started.', 'ගැටලුව සහ එය ආරම්භ වූ වේලාව විස්තර කරන්න.', 'Problem eka saha eka patan gaththa welaawa kiyanna.'],
  power: ['What happens with a known compatible charger or power supply? Does any light or sound appear?', 'ගැළපෙන charger එකක් හෝ power supply එකක් භාවිත කළ විට ආලෝකයක් හෝ ශබ්දයක් තිබේද?', 'Compatible charger ekak use karama light ekak hari sound ekak hari enawada?'],
  detail: ['Does it happen every time? Mention an error code or anything that changed before it began.', 'මෙය සෑම වරම සිදුවේද? Error code එකක් හෝ ඊට පෙර සිදු වූ වෙනසක් සඳහන් කරන්න.', 'Hema paarama meka wenawada? Error code ekak hari kalin wenas una deyak hari kiyanna.'],
  unavailable: ['The prediction service is unavailable. Your device details are saved in this chat.', 'අනාවැකි සේවාව දැනට නොමැත. උපාංග විස්තර මෙම සංවාදයේ සුරැකී ඇත.', 'Prediction service eka dan available naha. Device details chat eke save wela.'],
  abstain: ['The model found insufficient evidence. A technician should inspect the device.', 'ප්‍රමාණවත් තොරතුරු නොමැත. කාර්මික ශිල්පියෙකු උපාංගය පරීක්ෂා කළ යුතුය.', 'Model ekata evidence madi. Technician kenek device eka check karanna one.'],
  suggestion: ['Preliminary suggestion. A technician must verify the fault, price and duration.', 'මෙය මූලික යෝජනාවකි. දෝෂය, මිල සහ කාලය කාර්මික ශිල්පියෙකු තහවුරු කළ යුතුය.', 'Meka preliminary suggestion ekak. Fault eka, cost eka saha time eka technician kenek verify karanna one.'],
  draft: ['Review this repair request before submitting it.', 'යැවීමට පෙර මෙම අලුත්වැඩියා ඉල්ලීම පරීක්ෂා කරන්න.', 'Submit karanna kalin repair request eka balanna.'],
  forbidden: ['Your account cannot use that capability.', 'මෙම පහසුකම ඔබගේ ගිණුමට ලබා ගත නොහැක.', 'Oyage account ekata me option eka naha.'],
  repairs: ['Repairs visible to your account.', 'ඔබගේ ගිණුමට පෙනෙන අලුත්වැඩියා.', 'Oyage account ekata penena repairs.'],
  inventory: ['Matching inventory records. Compatibility requires a verified part specification.', 'ගැළපෙන තොග වාර්තා. උපාංග ගැළපීම තහවුරු කළ යුතුය.', 'Match wena stock records. Compatibility eka verify karanna one.'],
  report: ['Measured business records for the selected period.', 'තෝරාගත් කාලය සඳහා ව්‍යාපාර වාර්තා.', 'Select karapu period eke business records.'],
  knowledge: ['Approved knowledge excerpts. Verify applicability before carrying out a repair.', 'අනුමත දැනුම් කොටස්. අලුත්වැඩියාවට පෙර අදාළත්වය තහවුරු කරන්න.', 'Approved guide excerpts. Repair ekata kalin match wenawada balanna.'],
  help: ['Try repair status, diagnose my device, or another suggested prompt.', 'අලුත්වැඩියා තත්ත්වය, උපාංග පරීක්ෂාව හෝ යෝජිත ප්‍රශ්නයක් උත්සාහ කරන්න.', 'Repair status, diagnose my device hari suggested prompt ekak try karanna.'],
}

export const say = (key, language) => translated[key][{ en: 0, si: 1, singlish: 2 }[language] ?? 0]

export function detectLanguage(text) {
  if (/\p{Script=Sinhala}/u.test(text)) return 'si'
  return /\b(mage|eka|wenne|nah?a|ada|kochcharak|hadalada|tika|thiyenawada|monawada|kiyada|adu)\b/i.test(text) ? 'singlish' : 'en'
}

export function deviceCategory(text) {
  if (/laptop|ලැප්ටොප්/i.test(text)) return 'laptop'
  if (/desktop|ඩෙස්ක්ටොප්/i.test(text)) return 'desktop'
  if (/phone|mobile|ෆෝන්|දුරකථන/i.test(text)) return 'mobile'
  if (/tablet|ටැබ්ලට්/i.test(text)) return 'tablet'
  if (/^\s*(other|වෙනත්)\s*$/i.test(text)) return 'other'
  return null
}

export function intent(text) {
  if (/create a repair|submit repair|repair request|ඉල්ලීම/i.test(text)) return 'intake'
  if (/(?:recommend|suggest|best).*technician/i.test(text)) return 'allocation'
  if (/(?:technician.*available|available.*technician)/i.test(text)) return 'technician-availability'
  if (/(?:products?|items?).*(?:sold the most|best.sell)|top.sell|best.sell/i.test(text)) return 'sales-rank'
  if (/taking too long|overdue repairs/i.test(text)) return 'overdue-repairs'
  if (/business|revenue|workload|expenses?|profit|overdue|completed this week|kochcharak.*complete|ආදායම/i.test(text)) return 'report'
  if (/stock|inventory|spare part|replacement component|තොග/i.test(text)) return 'inventory'
  if (/pending repairs|similar completed repairs/i.test(text)) return 'repairs'
  if (/similar|knowledge|repair guide|troubleshooting guide/i.test(text)) return 'knowledge'
  if (/how much.*(?:repair|cost)|how long.*(?:repair|take)|estimated (?:cost|duration|time)|repair (?:cost|duration)/i.test(text)) return 'estimate'
  if (/status|track|assigned (?:repair )?jobs|invoice|collect|pay|history|ready|hadalada|තත්ත්වය|බිල්පත/i.test(text)) return 'repairs'
  if (/diagnos|analy[sz]e|estimate|cost to repair|symptom|turning on|charge|wenne|දෝෂ|නැහැ/i.test(text)) return 'diagnose'
  return 'help'
}

export function diagnosticTurn(context, message, language, mode) {
  const next = { ...context }
  const category = deviceCategory(message)
  if (!next.step) {
    next.mode = mode
    next.category = category
    if (intent(message) === 'diagnose' && !/^\s*(diagnose|analy[sz]e|estimate)\b/i.test(message)) next.symptoms = message
    next.step = category ? 'identity' : 'category'
    return { context: next, text: say(next.step, language) }
  }
  if (next.step === 'category') {
    if (!category) return { context: next, text: say('category', language) }
    next.category = category
    next.step = 'identity'
  } else if (next.step === 'identity') {
    const [brand, ...model] = message.split(/\s+/)
    if (!model.length || brand.length > 80 || model.join(' ').length > 100) return { context: next, text: say('identity', language) }
    next.brand = brand
    next.model = model.join(' ')
    next.step = next.symptoms ? 'followup' : 'symptoms'
  } else if (next.step === 'symptoms') {
    next.symptoms = message
    next.step = 'followup'
  } else {
    next.symptoms = `${next.symptoms}\n${message}`.slice(0, 2000)
    delete next.step
    return { context: next, complete: true }
  }
  return { context: next, text: diagnosticPrompt(next, language) }
}

export function diagnosticPrompt(context, language) {
  const prompt = context.step === 'followup'
    ? /power|turn|charg|wenne|ඔන්|චාජ/i.test(context.symptoms) ? 'power' : 'detail'
    : context.step
  return say(prompt, language)
}
