// Decides what counts as an internship and how each row is shown. Only titles, places and links are used.
export const COUNTRIES = {
    DE: 'Germany', FR: 'France', NL: 'Netherlands', GB: 'United Kingdom', ES: 'Spain', IT: 'Italy', CH: 'Switzerland', BE: 'Belgium', AT: 'Austria', SE: 'Sweden',
    PT: 'Portugal', PL: 'Poland', IE: 'Ireland', NO: 'Norway', RO: 'Romania', DK: 'Denmark', HU: 'Hungary', CZ: 'Czechia', FI: 'Finland', GR: 'Greece', LU: 'Luxembourg',
    LT: 'Lithuania', LV: 'Latvia', EE: 'Estonia', BG: 'Bulgaria', HR: 'Croatia', SK: 'Slovakia', SI: 'Slovenia', CY: 'Cyprus', MT: 'Malta', IS: 'Iceland',
};
const WORD = (words) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, 'iu');

const STUDENT_JOB = WORD('werkstudent(?:in|en|innen)?|working students?');
const CLEAR = WORD('interns|internships?|stagiaires?|stagiair\\(?e?\\)?|pr[aä]kti(?:kum|kant|kantin|kanten|kantinnen|ka)|pflichtpraktikum|placement student|industrial placement|tirocinio|stagista|becari[oa]s?|pr[aá]cticas');
const STAGE = WORD('stage');
const STAGE_COUNTRIES = new Set(['FR', 'BE', 'NL', 'IT', 'CH', 'LU']);
const NOT_STAGE = WORD('(?:early|late|growth|seed|multi|back|main|on|first|second|final)[- ]stage|stage (?:manager|management|hand|technician|lighting|gate|[1-4](?!\\s*(?:mois|months?|maanden|mesi)))');
// "intern" also means "internal" in German and Dutch, where it is then written in lower case.
const INTERN = /(?<![\p{L}\p{N}])(?:Intern|INTERN)(?![\p{L}\p{N}])/u;
const LOWER_INTERN = WORD('intern');
const INTERNAL_COUNTRIES = new Set(['DE', 'AT', 'CH', 'NL', 'BE', 'SE', 'NO', 'DK']);
// People who run internship programmes are not interns.
const STAFF = WORD('(?:internships?|interns?|praktikum|stage)[- ]?(?:program(?:me)?s?[- ])?(?:manager|coordinator|lead|recruiter|supervisor|betreuer|begeleider)');

/** Returns 'Internship', 'Working student' or null. */
export function kindOf(title, countries) {
    if (STAFF.test(title)) return null;
    if (STUDENT_JOB.test(title)) return 'Working student';
    if (CLEAR.test(title) || INTERN.test(title)) return 'Internship';
    if (LOWER_INTERN.test(title) && !countries.some((code) => INTERNAL_COUNTRIES.has(code))) return 'Internship';
    if (STAGE.test(title) && !NOT_STAGE.test(title) && countries.some((code) => STAGE_COUNTRIES.has(code))) return 'Internship';
    return null;
}

const TECH = WORD([
    'software', 'developers?', 'd[ée]veloppeu(?:r|se)(?:\\(?\\W?se\\)?)?', 'd[ée]veloppement (?:logiciel|web|mobile|informatique)', 'data', 'machine learning', 'llm', 'genai',
    'informati(?:k|ker|kerin|que|ca|ker:in)', 'wirtschaftsinformatik', 'cyber ?s[eé]curit[éy]|cyber', 'it-security', 'cloud', 'devops', 'sre', 'back-?end', 'front-?end', 'full-?stack', 'embedded',
    '(?:software|web|app|anwendungs|programm|spiele|java|frontend|backend|plattform)-?\\p{L}*entwickl(?:ung|er|erin)', 'entwickler(?:in)?', 'python', 'java', 'javascript', 'typescript', 'react', 'web', 'computer vision', 'robotics?', 'robotik', 'firmware', 'qa', 'computer science', 'programmier\\p{L}*',
].join('|'));
const NOT_TECH = WORD('business develop\\p{L}*|personalentwicklung|organisationsentwicklung|gesch[aä]ftsentwicklung|unternehmensentwicklung|projektentwicklung|produktentwicklung|\\p{L}*prozessentwicklung|standortentwicklung|immobilienentwicklung|stadtentwicklung|sales develop\\p{L}*');
// Short names only count in capitals, because "it" and "ai" are also ordinary words.
const TECH_SHORT = /(?<![\p{L}\p{N}])(?:IT|AI|KI|IA|ML|MLOps)(?![\p{L}\p{N}])/u;
export const isTech = (title) => {
    const bare = title.replace(new RegExp(NOT_TECH, 'giu'), ' ');
    return TECH.test(bare) || TECH_SHORT.test(bare);
};

// A title counts as English when it has no word that belongs to another language.
const FOREIGN = WORD([
    'werkstudent\\p{L}*', '\\p{L}*prakti(?:k|c)\\p{L}*', 'stage', 'stages', 'stagiair\\p{L}*', 'stagista', 'tirocinio', 'becari\\p{L}*', 'pr[aá]cticas', 'und', 'oder', 'im', 'f[uü]r', 'mit', 'als', 'zur', 'zum', 'bereich', 'der', 'die', 'das', 'von', 'bei', 'ab', 'mois', 'et', 'en',
    'de', 'du', 'des', 'la', 'le', 'les', 'pour', 'chez', 'assistante?', 'charg[ée]e?', 'ing[ée]nieure?', 'alternance', 'voor', 'van', 'het', 'een', 'bij', 'met', 'para', 'con', 'per', 'di', 'del', 'della', 'y', 'e', 'i', 'w', 'na', 'och', 'og', 'afstudeer\\p{L}*', 'meewerkstage',
].join('|'));
export function isEnglish(title) {
    const bare = title.replace(/\([^)]*\)|\b[mwfhdx](?:\s?[/|*]\s?[mwfhdxi])+\b/giu, ' ');
    return !FOREIGN.test(bare) && !/[äöüßàâçéèêëîïôûùœñãõåæøąćęłńśźżčřšžěůőűțș]/iu.test(bare) && WORD('interns?|internships?|working students?|placement|trainees?').test(bare);
}
