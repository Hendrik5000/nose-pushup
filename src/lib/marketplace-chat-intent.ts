import type { MarketplacePublishedVersion } from "@/lib/marketplace-authoring";
import { isExplicitMiraCodeRequest } from "./mira-response-policy";

export type MarketplaceChatAuthoringIntent = "create" | "edit-draft" | "edit-published";

const APP_WORD = /\b(?:alo\s*[- ]?\s*)?apps?\b/i;
const COMPOUND_APP_REQUEST = /\b(?:eine[nr]?|neue|eigene)\s+[\p{L}]{2,}apps?\b/iu;
const APP_COMPARISON_REQUEST =
  /^(?:mira[,:]\s*)?(?:bitte\s+)?(?:(?:eine|neue|eigene)\s+)?(?:[\p{L}\d]+[- ]+){0,3}(?:[\p{L}]{2,})?apps?\s+(?:(?:so|ähnlich|aehnlich)\s+)?wie\s+[\p{L}\d][\p{L}\d .-]*[.!]?$/iu;
const APP_DESCRIPTION =
  /\b(?:ist|sind|hat|haben|nutze|nutzt|gefällt|gefaellt|funktioniert|vergleiche|vergleich)\b/i;
const GAME_WORD =
  /\b(?:spiel(?:e|en)?|(?:rate|wort|denk|karten|memory|wissens|logik|brett|lern|mathe|zahlen|quiz)spiel(?:e|en)?|games?|quiz|puzzles?|rätsel|raetsel)\b/i;
// A direct request for a specific supported digital product, not an ordinary calculation or a PC purchase.
const DIRECT_CUSTOM_PRODUCT =
  /^(?:mira[,:\s]+)?(?:bitte\s+)?(?:erstelle|baue|entwickle|programmiere|entwirf)\s+(?:(?:mir|für mich)\s+)?(?:bitte\s+)?(?:ein(?:e[nr]?)?|mein(?:e[nr]?)?|neue[nr]?)\s+(?:(?:neue[nr]?|eigen(?:e[nr]?)?|kleine[nr]?)\s+)?(?:[\p{L}]+(?:rechner|umrechner)|umrechner|memory|labyrinth(?:spiel)?|strategiespiel|reaktionsspiel|geschicklichkeitsspiel|sammelspiel)\b/iu;
const CREATE_REQUEST =
  /\b(?:bau(?:e|en)?|erstell(?:e|en)?|entwerf(?:e|en)?|entwickl(?:e|en)?|gestalt(?:e|en)?|mach(?:e|en)?|programmier(?:e|en)?|create|build|design|make)\b/i;
const EDIT_REQUEST =
  /(?:^|[^\p{L}\p{N}_])(?:änder(?:e|n)?|aender(?:e|n)?|bearbeit(?:e|en)|aktualisier(?:e|en)|verbesser(?:e|en)|überarbeit(?:e|en)|ueberarbeit(?:e|en)|pass(?:e|t)?\s+an|anpass(?:e|n)|mach(?:e|en)?|füge|fuege|ergänz(?:e|en)|ergaenz(?:e|en)|entfern(?:e|en)|ersetz(?:e|en)|benenn(?:e|en)|setz(?:e|en)|kürz(?:e|n)|kuerz(?:e|n)|verlänger(?:e|en)|verlaenger(?:e|en)|gestalt(?:e|en)|edit|update|change|redesign|add|remove|replace)\b/iu;
const NEGATED_EDIT_COMMAND_PREFIX =
  /^(?:(?:mira[,:\s]+)?(?:bitte|please)\s+)?(?:(?:nicht|not)(?!\s+(?:nur|only))|kein(?:e[nr]?)?|nie|niemals|no|never|don['’]?t|do\s+not)\b/iu;
const NEGATED_EDIT_COMMAND_SUFFIX =
  /\b(?:nicht|kein(?:e[nr]?)?|nie|niemals|no|not|never|don['’]?t|do\s+not)\b(?:[.!?,]?\s+(?:bitte|please|danke|thanks))?[.!?,\s]*$/iu;
const ENGLISH_NEGATED_EDIT_REQUEST =
  /\b(?:i|we)\s+(?:do\s+not|don't|doesn't|does\s+not|won't|will\s+not|wouldn't|would\s+not|can't|cannot|can\s+not|couldn't|could\s+not|shouldn't|should\s+not)\s+(?:want|need|like|expect)\s+(?:you\s+to\s+)?(?:edit|update|change|redesign|add|remove|replace)\b/iu;
const DIRECT_DRAFT_EDIT =
  /^(?:mira[,:\s]+)?(?:bitte\s+)?(?:änder(?:e|n)?|aender(?:e|n)?|bearbeit(?:e|en)|aktualisier(?:e|en)|verbesser(?:e|en)|überarbeit(?:e|en)|ueberarbeit(?:e|en)|pass(?:e|t)?\s+an|mach(?:e|en)?|füge|fuege|ergänz(?:e|en)|ergaenz(?:e|en)|entfern(?:e|en)|ersetz(?:e|en)|benenn(?:e|en)|setz(?:e|en)|kürz(?:e|n)|kuerz(?:e|n)|verlänger(?:e|n)|verlaenger(?:e|n)|gestalt(?:e|en)|edit|update|change|redesign|add|remove|replace)\b/i;
const DRAFT_OBJECT =
  /\b(?:app|entwurf|vorschau|spiel|quiz|button|schaltfläche|schaltflaeche|text|farbe|liste|überschrift|ueberschrift|aktion|layout|seite|block|absatz|[\p{L}\p{N}-]*(?:tracker|tagebuch|journal|logbuch|planer|planner|haushalts-?buch|haushaltsbücher|medikamenten-?plan|medikamentenpläne))\b/iu;
const EXPLICITLY_NEW = /\b(?:neue|weiter(?:e|en)?|ander(?:e|en))\s+(?:alo\s*[- ]?\s*)?apps?\b/i;
const WANTS_APP =
  /\b(?:ich\s+(?:möchte|moechte|will|brauche|hätte\s+gern(?:e)?|haette\s+gern(?:e)?|wünsche\s+mir|wuensche\s+mir|(?:würde|wuerde)\s+gern(?:e)?)|wir\s+(?:möchten|moechten|wollen|brauchen)|i\s+(?:want|need|would\s+like|would\s+love)|i['’]d\s+(?:like|love)|we\s+(?:want|need|would\s+like|would\s+love)|we['’]d\s+(?:like|love))\b/iu;
const NEGATED_APP_REQUEST =
  /\b(?:kein(?:e[nr]?)?|ohne)\s+(?:(?:neu(?:e|en|er)|weitere[nr]?|eigene[nr]?|alo)\s+)*(?:[\p{L}]{2,})?apps?\b/iu;
const APP_LIKE_PRODUCT =
  /\b[\p{L}\p{N}-]*(?:tracker|tagebuch|journal|logbuch|planer|planner|rezeptbuch|kochbuch|haushalts-?buch|haushaltsbücher|medikamenten-?plan|medikamentenpläne)\b/iu;
const PERSONAL_VALUE_RECORD_TARGET =
  /\b(?:ausgaben?|einnahmen?|kosten|arbeitszeiten?|arbeitsstunden?|gewicht|schlaf|stimmung|trinkmenge|wasser(?:menge)?|mahlzeiten?|schritte|gewohnheiten?|expenses?|spending|incomes?|costs?|work(?:ing)?\s+hours?|weight|sleep|mood|water(?:\s+intake)?|meals?|steps|habits)\b/iu;
const PERSONAL_VALUE_RECORD_ACTION =
  /\b(?:festhalt\w*|festhält\w*|festhielt\w*|erfass\w*|protokollier\w*|eintrag\w*|notier\w*|aufzeichn\w*|track\w*|log(?:s|ged|ging)?|record\w*|dokumentier\w*|verfolg\w*|speicher\w*)\b/iu;
const NEGATED_PERSONAL_VALUE_RECORD =
  /\b(?:nicht(?!\s+nur\b)|kein(?:e[nr]?)?|keinesfalls|nie|niemals)\b/iu;
const ENGLISH_PERSONAL_VALUE_RECORD_ACTION = String.raw`(?:track\w*|log(?:s|ged|ging)?|record\w*)`;
const ENGLISH_NEGATED_PERSONAL_VALUE_RECORD = new RegExp(
  String.raw`\b(?:(?:don't|do\s+not|doesn't|does\s+not|didn't|did\s+not|won't|will\s+not|wouldn't|would\s+not|can't|cannot|shouldn't|should\s+not)\b[^.!?]{0,80}\b${ENGLISH_PERSONAL_VALUE_RECORD_ACTION}|(?:not|never)\s+(?:to\s+)?${ENGLISH_PERSONAL_VALUE_RECORD_ACTION}|(?:stop|avoid|quit|cease|give\s+up)\s+${ENGLISH_PERSONAL_VALUE_RECORD_ACTION})\b`,
  "iu",
);
const ENGLISH_LIST_OR_ADVICE_REQUEST =
  /\b(?:i|we)\s+(?:want|need|would\s+like|would\s+love)\s+(?:(?:a|some|the)\s+)?(?:lists?\s+of|tips?|ways?\s+to|advice|recommendations?|suggestions?|guidance|strategies?|methods?|approaches?|ideas?|examples?)\b/iu;
const EXPLICIT_TOOL_PURPOSE =
  /\b(?:tools?|werkzeuge?|hilfsmittel)\b[\s\S]{0,80}\b(?:für|fuer|zum|zur|um|mit\s+dem|mit\s+der|damit|to|for)\b/iu;
const NEGATED_TOOL_REQUEST =
  /\b(?:kein(?:e[nmr]?)?|ohne)\s+(?:(?:ein(?:e[nmr]?)?|eigen(?:e[nmr]?|es)?|neu(?:e[nmr]?|es)?|weiter(?:e[nr]?|es)?|alo)\s+)*(?:tools?|werkzeuge?|hilfsmittel)\b/iu;
const NEGATED_TOOL_PURPOSE =
  /\b(?:nicht(?!\s+nur\b)|not(?!\s+only\b))\b[^.!?]{0,160}\b(?:tools?|werkzeuge?|hilfsmittel)\b/iu;
const NEGATED_APP_LIKE_REQUEST =
  /\b(?:kein(?:e[nr]?)?\s+(?:(?:[\p{L}\p{N}-]+\s+){0,2})?[\p{L}\p{N}-]*(?:tracker|tagebuch|journal|logbuch|planer|planner|rezeptbuch|kochbuch|haushalts-?buch|haushaltsbücher|medikamenten-?plan|medikamentenpläne)|nicht\b\s*,?\s*(?:(?:dass\s+)?(?:(?:du|ich|wir|man)\s+)?(?:(?:mir|dir|uns)\s+)?|(?:(?:unbedingt|noch|weiter(?:e|n)?|mehr)\s+)?)?(?:ein(?:e[nmr]?)?\s+)?[\p{L}\p{N}-]*(?:tracker|tagebuch|journal|logbuch|planer|planner|rezeptbuch|kochbuch|haushalts-?buch|haushaltsbücher|medikamenten-?plan|medikamentenpläne))\b/iu;
const ENGLISH_NEGATED_APP_LIKE_REQUEST =
  /\b(?:don't|do\s+not|doesn't|does\s+not|didn't|did\s+not|couldn't|could\s+not|won't|will\s+not|wouldn't|would\s+not|can't|cannot|can\s+not|shouldn't|should\s+not)\b[^.!?]{0,160}\b[\p{L}\p{N}-]*(?:tracker|tagebuch|journal|logbuch|planer|planner|rezeptbuch|kochbuch|haushalts-?buch|haushaltsbücher|medikamenten-?plan|medikamentenpläne)\b/iu;
const ENGLISH_NEGATED_APP_CREATION_REQUEST =
  /\b(?:don't|do\s+not|doesn't|does\s+not|didn't|did\s+not|couldn't|could\s+not|won't|will\s+not|wouldn't|would\s+not|can't|cannot|can\s+not|shouldn't|should\s+not)\b[^.!?]{0,160}\b(?:create|build|design|make)\b[^.!?]{0,80}\bapps?\b/iu;
const APP_LIKE_INTENT_CLAUSE_BREAK =
  /([.!?;\n]+|\b(?:aber|sondern|jedoch|dafür|stattdessen|but|instead|rather)\b|,\s*(?=nicht\b))/iu;
const PERSONAL_VALUE_RECORD_INTENT_CLAUSE_BREAK =
  /[.!?;\n]+|\b(?:aber|sondern|jedoch|dafür|stattdessen|but|instead|rather)\b|,\s*(?=(?:i|we)\b)|\band\s+(?=(?:i|we)\b)/iu;
const POSITIVE_APP_LIKE_ALTERNATIVE =
  /^\s*(?:(?:bitte|lieber)\s+)?ein(?:e[nmr]?)?\s+(?:(?:[\p{L}\p{N}-]+\s+){0,2})?[\p{L}\p{N}-]*(?:tracker|tagebuch|journal|logbuch|planer|planner|rezeptbuch|kochbuch|haushalts-?buch|haushaltsbücher|medikamenten-?plan|medikamentenpläne)\b/iu;
const NON_PRODUCT_APP_LIKE_ALTERNATIVE = new RegExp(
  [
    "\\b(?:liste|sammlung|ideen|beispiele|tipp(?:s)?|vergleich|",
    "übersicht|uebersicht|ratgeber|rezeptsammlung|infos?|",
    "informationen|details|wissen|erklär(?:ung|ungen)|",
    "erklaer(?:ung|ungen)|funktionen?|funktionsweise|",
    "erfahrungen?|nutzen|vorteile|nachteile|mehr\\s+(?:über|ueber))\\b",
  ].join(""),
  "iu",
);
const FIRST_PERSON_APP_CAPABILITY_QUESTION =
  /^(?:mira[,:]\s*)?(?:kann|könnte|koennte|darf|soll)\s+ich\b[^.!?]*\??\s*$/iu;
const APP_CAPABILITY_QUESTION =
  /^(?:mira[,:]\s*)?(?:kannst|könntest|koenntest)\s+du\b[^.!?]*\??\s*$/iu;
const ENGLISH_APP_CAPABILITY_QUESTION =
  /^(?:mira[,:]\s*)?(?:can|could|would)\s+you\b[^.!?]*\??\s*$/iu;
const INDIRECT_APP_CAPABILITY_QUESTION =
  /^(?:mira[,:]\s*)?(?:sag(?:e)?\s+mir|erklär(?:e|en)?\s+mir|erklaer(?:e|en)?\s+mir)\s*,?\s*ob\s+du\b[^.!?]*\b(?:kannst|könntest|koenntest)\b[.!?]?\s*$/iu;
const APP_LIKE_TARGET_NOUN = String.raw`(?:(?:[\p{L}\p{N}-]+\s+){0,2})?[\p{L}\p{N}-]*(?:apps?|tracker|tagebuch|journal|logbuch|planer|planner|rezeptbuch|kochbuch|haushalts-?buch|haushaltsbücher|medikamenten-?plan|medikamentenpläne)`;
const DETERMINED_APP_TARGET = new RegExp(
  String.raw`\b(?:ein(?:e[nmr]?)?|neue[nr]?|eigene[nr]?|diese[nr]?|dieses|die|mein(?:e[nr]?)?|dein(?:e[nr]?)?|unser(?:e[nr]?)?|euer(?:e[nr]?)?|a|an|the|my|your|our|their)\s+${APP_LIKE_TARGET_NOUN}\b`,
  "iu",
);
const FIRST_PERSON_APP_LIKE_PRODUCT_WISH = new RegExp(
  String.raw`\b(?:i\s+wish\s+i\s+had|ich\s+wünschte,?\s+ich\s+hätte)\s+${DETERMINED_APP_TARGET.source}`,
  "iu",
);
// Only the complete declarative sentence is a wish; anchoring avoids questions,
// conditionals, advice requests, and negations becoming creation commands.
const ENGLISH_DIRECT_APP_LIKE_PRODUCT_WISH = new RegExp(
  String.raw`^(?:mira[,:]\s*)?i\s+could\s+(?:really\s+)?use\s+${DETERMINED_APP_TARGET.source}[.!]?$`,
  "iu",
);
// German book and planner nouns can mean physical products, so this direct-wish
// shortcut is limited to explicit app and tracker targets.
const GERMAN_DIRECT_APP_TARGET_NOUN = String.raw`(?:[\p{L}\p{N}-]+\s+){0,2}[\p{L}\p{N}-]*(?:apps?|tracker)`;
const GERMAN_DIRECT_DETERMINED_APP_TARGET = new RegExp(
  String.raw`\b(?:ein(?:e[nmr]?)?|neue[nmr]?|eigene[nmr]?|diese[nmr]?|dieses|die|mein(?:e[nmr]?)?|dein(?:e[nmr]?)?|unser(?:e[nmr]?)?|euer(?:e[nmr]?)?)\s+${GERMAN_DIRECT_APP_TARGET_NOUN}\b`,
  "iu",
);
const GERMAN_DIRECT_APP_LIKE_PRODUCT_WISH = new RegExp(
  String.raw`^(?:mira[,:]\s*)?ich\s+könnte\s+(?:wirklich\s+)?${GERMAN_DIRECT_DETERMINED_APP_TARGET.source}\s+gebrauchen[.!]?$`,
  "iu",
);
const ENGLISH_DIRECT_APP_CREATION_QUESTION = new RegExp(
  String.raw`^(?:mira[,:]\s*)?(?:can|could|would)\s+you\s+(?:please\s+)?(?:help\s+(?:(?:me|us)\s+)?(?:to\s+)?)?(?:create|build|design|make)\s+(?:(?:me|for\s+me)\s+)?(?:a|an|the|my|your|our|their)\s+${APP_LIKE_TARGET_NOUN}\b`,
  "iu",
);
const PERSONAL_APP_TARGET = new RegExp(
  String.raw`(?:\b(?:mir|uns|für\s+mich|fuer\s+mich|für\s+uns|fuer\s+uns)\b[^.!?]*\b${APP_LIKE_TARGET_NOUN}\b|\b${APP_LIKE_TARGET_NOUN}\b[^.!?]*\b(?:für\s+mich|fuer\s+mich|für\s+uns|fuer\s+uns)\b)`,
  "iu",
);
const INFORMATION_QUESTION =
  /^(?:mira[,:]\s*)?(?:sag(?:e)?\s+mir|wie|warum|wo|wann|wer|was|welche|kennst|gibt)\b|^(?:mira[,:]\s*)?(?:erklär(?:e|en)?|erklaer(?:e|en)?)\b/i;
const ENGLISH_INFORMATION_QUESTION =
  /^(?:mira[,:]\s*)?(?:what|why|how|where|when|who|which|do|does|did|is|are|am|should|would)\b/i;
const INDIRECT_INFORMATION_REQUEST =
  /\b(?:ich\s+(?:(?:möchte|moechte|will|(?:würde|wuerde)\s+gern(?:e)?)\s+(?:(?:mal|mehr|noch\s+mehr)\s+)?(?:wissen|erfahren|herausfinden|rausfinden|lernen|nachsehen|nachschauen|prüfen|pruefen|sehen|schauen|verstehen|checken)|(?:(?:möchte|moechte|will|(?:würde|wuerde)\s+gern(?:e)?)\s+)(?:(?:noch\s+)?mehr)\s+(?:über|ueber)\b)|kannst\s+du\s+(?:mir\s+)?(?:erklären|erklaeren|sagen))\b/iu;
const ENGLISH_INDIRECT_INFORMATION_REQUEST =
  /\b(?:i|we)(?:\s+would|['’]d)\s+(?:like|love)\s+to\s+(?:know|learn|find\s+out|understand|see|check)\b/iu;
const ENGLISH_WANT_TO_KNOW_INFORMATION_REQUEST =
  /\b(?:i|we)\s+(?:want|need)\s+to\s+(?:know|learn|find\s+out|understand)\b/iu;

function isDirectAppCreationQuestion(message: string): boolean {
  return (
    ENGLISH_DIRECT_APP_CREATION_QUESTION.test(message) ||
    (APP_CAPABILITY_QUESTION.test(message) &&
      !INDIRECT_INFORMATION_REQUEST.test(message) &&
      CREATE_REQUEST.test(message) &&
      (DETERMINED_APP_TARGET.test(message) || PERSONAL_APP_TARGET.test(message)))
  );
}

const APP_OVERVIEW_REQUEST =
  /\bapps?\s*[- ]\s*(?:übersicht|uebersicht|liste|tipps|vergleich|ratgeber|erklärung|erklaerung)\b|\b(?:übersicht|uebersicht|liste|tipps|vergleich|ratgeber|erklärung|erklaerung)\s+(?:zu|über|ueber|von)\s+apps?\b/i;
const PLAIN_LIST_RESULT_REQUEST =
  /^(?:mira[,:]\s*)?(?:bitte\s+)?(?:(?:erstell(?:e|en)?|mach(?:e|en)?|bau(?:e|en)?|schreib(?:e|en)?|gib|zeig(?:e|en)?)\s+(?:(?:mir|für mich)\s+)?|(?:kannst|könntest)\s+du\s+(?:(?:mir|für mich)\s+)?|ich\s+(?:möchte|moechte|will|brauche|hätte\s+gern(?:e)?|haette\s+gern(?:e)?)\s+)(?:(?:ein(?:e[nmr]?)?|die|der|den|das|keine[nr]?)\s+)?(?:[\p{L}\p{N}-]+\s+){0,2}(?:liste|sammlung)\b/iu;
const APP_SEQUENCE_WORDS = String.raw`(?:danach|dann|anschließend|anschliessend|zusätzlich|außerdem)`;
const COORDINATED_APP_TARGET_AFTER_LIST = new RegExp(
  String.raw`\b(?:und\s+)?${APP_SEQUENCE_WORDS}\s+(?:(?:mir|für\s+mich)\s+)?(?:ein(?:e[nmr]?)?|neue[nr]?|eigene[nr]?)\s+(?:[\p{L}\p{N}-]+\s+){0,2}(?:apps?|tracker|tagebuch|journal|logbuch|planer|planner|rezeptbuch|kochbuch)\b`,
  "iu",
);
const COORDINATED_LIST_RESULT_AFTER_LIST = new RegExp(
  String.raw`\b(?:und\s+)?${APP_SEQUENCE_WORDS}\s+(?:(?:mir|für\s+mich)\s+)?(?:ein(?:e[nmr]?)?|neue[nr]?|eigene[nr]?)\s+(?:[\p{L}\p{N}-]+\s+){0,2}(?:[\p{L}\p{N}-]*liste|[\p{L}\p{N}-]*sammlung)\b`,
  "iu",
);
const PLAIN_LIST_FOLLOWUP_REQUEST = new RegExp(
  String.raw`^(?:mira[,:]\s*)?(?:bitte\s+)?(?:(?:${APP_SEQUENCE_WORDS})\s+)?${CREATE_REQUEST.source}\s+(?:(?:${APP_SEQUENCE_WORDS})\s+)?(?:(?:mir|für\s+mich)\s+)?(?:(?:${APP_SEQUENCE_WORDS})\s+)?(?:(?:ein(?:e[nmr]?)?|die|der|den|das|keine[nr]?)\s+)?(?:[\p{L}\p{N}-]+\s+){0,2}(?:[\p{L}\p{N}-]*(?:liste|sammlung)|lists?)\b`,
  "iu",
);
const APP_CREATION_LEAD = new RegExp(
  String.raw`^(?:mira[,:]\s*)?(?:bitte\s+)?(?:(?:${APP_SEQUENCE_WORDS})\s+)?${CREATE_REQUEST.source}`,
  "iu",
);
const INTERACTIVE_SHOPPING_LIST_REQUEST =
  /\beinkaufs(?:liste|zettel)\b[\s\S]{0,80}\b(?:zum\s+abhaken|die\s+(?:(?:ich|man)\s+)?abhaken\s+kann|die\s+sich\s+abhaken\s+(?:lässt|laesst))\b/iu;
const NEGATED_SHOPPING_LIST_REQUEST =
  /\b(?:kein(?:e[nr]?)?|ohne)\s+(?:(?:eine[nmr]?|den|der|das|meine[nr]?|eigene[nr]?|neue[nr]?)\s+)?einkaufs(?:liste|zettel)\b/iu;
const CHECKLIST_PRODUCT = String.raw`(?:to[\s-]?dos?(?:[\s-]?listen?)?|aufgaben(?:[\s-]?listen?)?|checklist(?:e|en)?|packlisten?|putz(?:[\s-]?(?:listen?|plan|pläne|plaene|routinen?))|haushalts(?:listen?|plan|pläne|plaene)|(?:(?:morgen|abend)[\s-]?)?routinen?(?:[\s-]?(?:listen?|plan|pläne|plaene))?|wochenplan|wochenpläne|wochenplaene|lernpl(?:an|äne|aene)|studienpl(?:an|äne|aene)|leselisten?)`;
const INTERACTIVE_CHECKLIST_REQUEST = new RegExp(
  String.raw`\b${CHECKLIST_PRODUCT}\b[\s\S]{0,80}\b(?:zum\s+abhaken|(?:den|die|das|welche)\s+(?:(?:ich|man)\s+)?abhaken\s+kann|die\s+sich\s+abhaken\s+(?:lässt|laesst)|abhakbar(?:e[nr]?)?|mit\s+(?:checkboxen|kontrollkästchen|kontrollkaestchen|kästchen))\b`,
  "iu",
);
const CHECKLIST_INTENT_CLAUSE_BREAK =
  /[.!?;\n]+|\b(?:und|aber|oder|and|but|or)\b(?=\s+(?:bitte\s+)?(?:sag(?:e)?|erklär(?:e|en)?|erklaer(?:e|en)?|frag(?:e)?|frage|prüf(?:e|en)?|pruef(?:e|en)?|ob|wie|warum|was|wer|wo|wann|welch\w*|tell|ask|explain|whether|how|why|what|who|where|when|which)\b)/iu;
const NEGATED_CHECKLIST_REQUEST = new RegExp(
  String.raw`\b(?:kein(?:e[nr]?)?|ohne|nicht)\s+(?:(?:ein(?:e[nmr]?)?|meine[nr]?|eigene[nr]?|neue[nr]?|interaktive[nr]?|weitere[nr]?)\s+){0,2}(?:liste\s+(?:mit|aus|von)\s+)?\b${CHECKLIST_PRODUCT}\b`,
  "iu",
);
const NEGATED_INTERACTIVE_CHECKLIST_REQUEST = new RegExp(
  String.raw`\b${CHECKLIST_PRODUCT}\b[\s\S]{0,80}\b(?:nicht|kein(?:e[nr]?)?)\s+(?:zum\s+abhaken|abhakbar(?:e[nr]?)?|(?:den|die|das|welche)\s+(?:(?:ich|man)\s+)?abhaken\s+kann|die\s+sich\s+abhaken\s+(?:lässt|laesst)|mit\s+(?:checkboxen|kontrollkästchen|kontrollkaestchen|kästchen))\b`,
  "iu",
);

function hasExplicitInteractiveShoppingListRequest(message: string): boolean {
  return message
    .split(CHECKLIST_INTENT_CLAUSE_BREAK)
    .some(
      (clause) =>
        INTERACTIVE_SHOPPING_LIST_REQUEST.test(clause) &&
        (CREATE_REQUEST.test(clause) || WANTS_APP.test(clause)) &&
        !NEGATED_SHOPPING_LIST_REQUEST.test(clause),
    );
}

function hasExplicitInteractiveChecklistRequest(message: string): boolean {
  return message
    .split(CHECKLIST_INTENT_CLAUSE_BREAK)
    .some(
      (clause) =>
        INTERACTIVE_CHECKLIST_REQUEST.test(clause) &&
        (CREATE_REQUEST.test(clause) || WANTS_APP.test(clause)) &&
        !NEGATED_CHECKLIST_REQUEST.test(clause) &&
        !NEGATED_INTERACTIVE_CHECKLIST_REQUEST.test(clause),
    );
}

function isNegatedExplicitCreationFollowUp(message: string): boolean {
  const firstCommand =
    message.split(/[.!?;,\n]+|\b(?:aber|sondern|jedoch|but|instead|rather)\b/iu)[0]?.trim() ?? "";
  return (
    firstCommand.length > 0 &&
    (NEGATED_EDIT_COMMAND_PREFIX.test(firstCommand) ||
      NEGATED_EDIT_COMMAND_SUFFIX.test(firstCommand) ||
      NEGATED_APP_REQUEST.test(firstCommand) ||
      ENGLISH_NEGATED_APP_CREATION_REQUEST.test(firstCommand) ||
      isNegatedAppLikeRequest(firstCommand))
  );
}

function hasSubsequentExplicitAppCreation(message: string): boolean {
  const followUpSeparators =
    /\b(?:und|and)\s+(?:(?:wenn|if)\s+(?:ja|yes)\s*[,;:]?\s*)?|,\s*(?:(?:wenn|if)\s+(?:ja|yes)\s*[,;:]?\s*)?/giu;
  for (const separator of message.matchAll(followUpSeparators)) {
    const precedingRequest = message.slice(0, separator.index);
    const followUp = message.slice(separator.index + separator[0].length).trim();
    const hasAppTargetBefore =
      APP_WORD.test(precedingRequest) ||
      COMPOUND_APP_REQUEST.test(precedingRequest) ||
      APP_LIKE_PRODUCT.test(precedingRequest);
    if (
      hasAppTargetBefore &&
      APP_CREATION_LEAD.test(followUp) &&
      !PLAIN_LIST_FOLLOWUP_REQUEST.test(followUp) &&
      !isNegatedExplicitCreationFollowUp(followUp)
    ) {
      return true;
    }
  }

  return message
    .split(/[.!?;\n]+|\b(?:aber|sondern|jedoch|but)\b/iu)
    .slice(1)
    .some((clause) => {
      const trimmedClause = clause.trim();
      const hasAppTarget =
        APP_WORD.test(trimmedClause) ||
        COMPOUND_APP_REQUEST.test(trimmedClause) ||
        APP_LIKE_PRODUCT.test(trimmedClause);
      return (
        hasAppTarget &&
        !isPlainListResultRequest(trimmedClause) &&
        (CREATE_REQUEST.test(trimmedClause) || WANTS_APP.test(trimmedClause))
      );
    });
}

function hasExplicitAppCreationAfterList(remainder: string): boolean {
  return remainder
    .split(/[,.!?;\n]+|\b(?:und|and)\b/iu)
    .slice(1)
    .some((clause) => {
      const candidate = clause.trim();
      const hasAppTarget =
        APP_WORD.test(candidate) ||
        COMPOUND_APP_REQUEST.test(candidate) ||
        APP_LIKE_PRODUCT.test(candidate);
      return (
        hasAppTarget &&
        !PLAIN_LIST_RESULT_REQUEST.test(candidate) &&
        !PLAIN_LIST_FOLLOWUP_REQUEST.test(candidate) &&
        APP_CREATION_LEAD.test(candidate)
      );
    });
}

function isPlainListResultRequest(message: string): boolean {
  const match = PLAIN_LIST_RESULT_REQUEST.exec(message);
  if (!match) return false;
  const remainder = message.slice(match[0].length);
  return (
    !APP_WORD.test(match[0]) &&
    !COMPOUND_APP_REQUEST.test(match[0]) &&
    (!COORDINATED_APP_TARGET_AFTER_LIST.test(remainder) ||
      COORDINATED_LIST_RESULT_AFTER_LIST.test(remainder)) &&
    !hasExplicitAppCreationAfterList(remainder)
  );
}

function hasNonProductAppLikePrefix(clause: string): boolean {
  const product = APP_LIKE_PRODUCT.exec(clause);
  return product ? NON_PRODUCT_APP_LIKE_ALTERNATIVE.test(clause.slice(0, product.index)) : false;
}

function isNegatedAppLikeRequest(clause: string): boolean {
  return NEGATED_APP_LIKE_REQUEST.test(clause) || ENGLISH_NEGATED_APP_LIKE_REQUEST.test(clause);
}

function hasPositiveAppLikeProductRequest(message: string): boolean {
  const clauses = message.split(APP_LIKE_INTENT_CLAUSE_BREAK);
  if (
    ENGLISH_DIRECT_APP_LIKE_PRODUCT_WISH.test(message) ||
    GERMAN_DIRECT_APP_LIKE_PRODUCT_WISH.test(message)
  ) {
    return true;
  }
  for (let index = 0; index < clauses.length; index += 2) {
    const clause = clauses[index] ?? "";
    if (
      !APP_LIKE_PRODUCT.test(clause) ||
      isNegatedAppLikeRequest(clause) ||
      hasNonProductAppLikePrefix(clause)
    ) {
      continue;
    }
    if (
      CREATE_REQUEST.test(clause) ||
      WANTS_APP.test(clause) ||
      FIRST_PERSON_APP_LIKE_PRODUCT_WISH.test(clause)
    ) {
      return true;
    }

    const previousClause = clauses[index - 2] ?? "";
    const separator = clauses[index - 1] ?? "";
    if (
      index >= 2 &&
      /\b(?:aber|sondern|jedoch|dafür|stattdessen|but|instead|rather)\b/iu.test(separator) &&
      (isNegatedAppLikeRequest(previousClause) || NEGATED_APP_REQUEST.test(previousClause)) &&
      (CREATE_REQUEST.test(previousClause) || WANTS_APP.test(previousClause)) &&
      POSITIVE_APP_LIKE_ALTERNATIVE.test(clause)
    ) {
      return true;
    }
  }
  return false;
}

function hasExplicitToolPurposeRequest(message: string): boolean {
  const clauses = message.split(APP_LIKE_INTENT_CLAUSE_BREAK);
  for (let index = 0; index < clauses.length; index += 2) {
    const clause = clauses[index] ?? "";
    if (
      EXPLICIT_TOOL_PURPOSE.test(clause) &&
      (CREATE_REQUEST.test(clause) || WANTS_APP.test(clause)) &&
      !NEGATED_TOOL_REQUEST.test(clause) &&
      !NEGATED_TOOL_PURPOSE.test(clause)
    ) {
      return true;
    }
  }
  return false;
}

function hasExplicitPersonalValueRecordRequest(message: string): boolean {
  return message.split(PERSONAL_VALUE_RECORD_INTENT_CLAUSE_BREAK).some((clause) => {
    return (
      PERSONAL_VALUE_RECORD_TARGET.test(clause) &&
      PERSONAL_VALUE_RECORD_ACTION.test(clause) &&
      (CREATE_REQUEST.test(clause) || WANTS_APP.test(clause)) &&
      !NEGATED_PERSONAL_VALUE_RECORD.test(clause) &&
      !ENGLISH_NEGATED_PERSONAL_VALUE_RECORD.test(clause) &&
      !ENGLISH_LIST_OR_ADVICE_REQUEST.test(clause) &&
      !isPlainListResultRequest(clause) &&
      !INFORMATION_QUESTION.test(clause) &&
      !INDIRECT_INFORMATION_REQUEST.test(clause) &&
      !ENGLISH_INDIRECT_INFORMATION_REQUEST.test(clause) &&
      !ENGLISH_WANT_TO_KNOW_INFORMATION_REQUEST.test(clause)
    );
  });
}

/** Recognize explicit app-building requests in a single ordinary Mira message only. */
export function classifyMarketplaceChatIntent(
  text: string,
  hasActiveDraft = false,
  activeDraftName?: string,
): MarketplaceChatAuthoringIntent | null {
  const message = text.normalize("NFKC").trim();
  if (!message) return null;
  const hasAppWord = APP_WORD.test(message) || COMPOUND_APP_REQUEST.test(message);
  const wantsInteractiveShoppingList = hasExplicitInteractiveShoppingListRequest(message);
  const wantsInteractiveChecklist = hasExplicitInteractiveChecklistRequest(message);
  const isFirstPersonAppCapabilityQuestion =
    FIRST_PERSON_APP_CAPABILITY_QUESTION.test(message) &&
    !/\b(?:kannst|könntest|koenntest)\s+du\b/iu.test(message) &&
    (hasAppWord || APP_LIKE_PRODUCT.test(message));
  const hasAppCapabilityTarget = hasAppWord || APP_LIKE_PRODUCT.test(message);
  const isAppCapabilityQuestion =
    hasAppCapabilityTarget &&
    (APP_CAPABILITY_QUESTION.test(message) ||
      ENGLISH_APP_CAPABILITY_QUESTION.test(message) ||
      INDIRECT_APP_CAPABILITY_QUESTION.test(message)) &&
    !isDirectAppCreationQuestion(message);
  const hasPersonalValueRecordRequest = hasExplicitPersonalValueRecordRequest(message);
  const isInformationalOnly =
    (INFORMATION_QUESTION.test(message) ||
      ENGLISH_INFORMATION_QUESTION.test(message) ||
      INDIRECT_INFORMATION_REQUEST.test(message) ||
      ENGLISH_INDIRECT_INFORMATION_REQUEST.test(message) ||
      ENGLISH_WANT_TO_KNOW_INFORMATION_REQUEST.test(message) ||
      ENGLISH_LIST_OR_ADVICE_REQUEST.test(message) ||
      isAppCapabilityQuestion) &&
    !hasSubsequentExplicitAppCreation(message) &&
    !hasPersonalValueRecordRequest &&
    !isDirectAppCreationQuestion(message);
  if (
    (isPlainListResultRequest(message) &&
      !wantsInteractiveShoppingList &&
      !wantsInteractiveChecklist) ||
    isInformationalOnly ||
    isFirstPersonAppCapabilityQuestion ||
    ((NEGATED_TOOL_REQUEST.test(message) || NEGATED_TOOL_PURPOSE.test(message)) &&
      !hasExplicitToolPurposeRequest(message) &&
      !hasSubsequentExplicitAppCreation(message)) ||
    (ENGLISH_NEGATED_APP_CREATION_REQUEST.test(message) &&
      !hasSubsequentExplicitAppCreation(message)) ||
    (NEGATED_APP_REQUEST.test(message) && !hasPositiveAppLikeProductRequest(message)) ||
    (NEGATED_SHOPPING_LIST_REQUEST.test(message) && !wantsInteractiveShoppingList) ||
    (isNegatedAppLikeRequest(message) && !hasPositiveAppLikeProductRequest(message)) ||
    APP_OVERVIEW_REQUEST.test(message) ||
    isExplicitMiraCodeRequest(message)
  ) {
    return null;
  }

  if (DIRECT_CUSTOM_PRODUCT.test(message))
    return NEGATED_EDIT_COMMAND_SUFFIX.test(message) || isNegatedEditRequest(message)
      ? null
      : "create";
  if (wantsInteractiveShoppingList || wantsInteractiveChecklist) return "create";
  if (hasExplicitToolPurposeRequest(message)) return "create";
  if (hasPersonalValueRecordRequest) return "create";

  if (hasAppWord && EXPLICITLY_NEW.test(message) && CREATE_REQUEST.test(message)) {
    return "create";
  }

  if (hasActiveDraft && EDIT_REQUEST.test(message) && !isNegatedEditRequest(message)) {
    const normalizedMessage = normalizeAppName(message);
    const referencesActiveName =
      activeDraftName !== undefined &&
      normalizedMessage.includes(normalizeAppName(activeDraftName));
    const refersToCurrentDraft = /\b(?:diese[rn]?|den|dem)\s+(?:app|entwurf|vorschau)\b/i.test(
      message,
    );
    if (
      referencesActiveName ||
      refersToCurrentDraft ||
      (!hasAppWord && (DIRECT_DRAFT_EDIT.test(message) || DRAFT_OBJECT.test(message)))
    ) {
      return "edit-draft";
    }
  }

  if (hasPositiveAppLikeProductRequest(message)) return "create";

  if (GAME_WORD.test(message) && (CREATE_REQUEST.test(message) || WANTS_APP.test(message))) {
    return "create";
  }

  if (
    hasAppWord &&
    ((APP_COMPARISON_REQUEST.test(message) && !APP_DESCRIPTION.test(message)) ||
      (CREATE_REQUEST.test(message) && /\b(?:eine|neue|eigene)\b/i.test(message)))
  ) {
    return "create";
  }
  if (hasAppWord && EDIT_REQUEST.test(message) && !isNegatedEditRequest(message)) {
    return "edit-published";
  }
  if (hasAppWord && (CREATE_REQUEST.test(message) || WANTS_APP.test(message))) {
    return "create";
  }
  return null;
}

function normalizeAppName(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE");
}

function isNegatedEditRequest(message: string) {
  const commandClauses = message
    .trim()
    .split(/[.!?;\n]+|\b(?:aber|sondern|jedoch|dafür|stattdessen|but|instead|rather)\b/iu)
    .filter((clause) => EDIT_REQUEST.test(clause));
  return (
    commandClauses.length > 0 &&
    commandClauses.every((clause) => {
      const candidate = clause.trim();
      return (
        NEGATED_EDIT_COMMAND_PREFIX.test(candidate) ||
        NEGATED_EDIT_COMMAND_SUFFIX.test(candidate) ||
        ENGLISH_NEGATED_EDIT_REQUEST.test(candidate)
      );
    })
  );
}

export type MarketplaceAppReference =
  | { status: "matched"; app: MarketplacePublishedVersion }
  | { status: "none"; apps: readonly MarketplacePublishedVersion[] }
  | { status: "ambiguous"; apps: readonly MarketplacePublishedVersion[] };

/** Match only an exact published app name in the message and only among apps the admin can manage. */
export function findMarketplaceAppReference(
  text: string,
  apps: readonly MarketplacePublishedVersion[],
): MarketplaceAppReference {
  const message = normalizeAppName(text);
  const manageable = apps.filter((app) => app.canManage);
  const matches = manageable.filter((app) => {
    const name = normalizeAppName(app.manifest.name);
    return name.length >= 2 && message.includes(name);
  });
  if (!matches.length) return { status: "none", apps: manageable };

  const longestNameLength = Math.max(
    ...matches.map((app) => normalizeAppName(app.manifest.name).length),
  );
  const mostSpecific = matches.filter(
    (app) => normalizeAppName(app.manifest.name).length === longestNameLength,
  );
  if (mostSpecific.length !== 1) return { status: "ambiguous", apps: mostSpecific };
  return { status: "matched", app: mostSpecific[0] };
}
