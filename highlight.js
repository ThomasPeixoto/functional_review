/* Term colouring for the methods review reader (adapted from validation/app/highlight.js, 08/12/2026).
 * Purely lexical, applied to the text nodes of the paper (tables, quotes and links stay intact).
 * Groups: study area (Western Atlantic + Tropical Eastern Pacific since 07/12), outside, functional,
 * individual biology / behaviour (signals of single-species studies), method and scale, result.
 * Longer phrases win over shorter ones; the first group that matches at a position wins.
 */
(function () {
  "use strict";

  const GROUPS = [
    {
      id: "wa", label: "Área de estudo",
      terms: [
        "western atlantic", "southwestern atlantic", "south-western atlantic", "south atlantic", "tropical atlantic",
        "caribbean", "antilles", "lesser antilles", "greater antilles", "gulf of mexico", "yucat[aá]n", "mexican caribbean",
        "quintana roo", "belize", "honduras", "nicaragua", "costa rica", "panam[aá]", "bocas del toro", "san blas",
        "guna yala", "colombia\\w*", "santa marta", "san andr[eé]s", "venezuela\\w*", "los roques", "cura[cç]ao",
        "bonaire", "aruba", "trinidad", "tobago", "barbados", "grenada", "st\\.? vincent", "st\\.? lucia", "martinique",
        "guadeloupe", "dominica", "antigua", "st\\.? kitts", "virgin islands", "st\\.? croix", "st\\.? john",
        "st\\.? thomas", "puerto ric\\w*", "dominican republic", "hispaniola", "haiti", "jamaica\\w*", "cuba\\w*",
        "cayman\\w*", "bahamas", "bahamian", "turks and caicos", "guadeloupe", "mesoamerican", "guian\\w*", "suriname",
        "brazil\\w*", "brasil\\w*", "abrolhos", "fernando de noronha", "noronha", "rocas atoll", "atol das rocas",
        "st\\.? peter and st\\.? paul", "saint peter and saint paul", "s[aã]o pedro e s[aã]o paulo", "trindade",
        "martin vaz", "vit[oó]ria-trindade", "bahia", "pernambuco", "para[ií]ba", "rio grande do norte", "cear[aá]",
        "alagoas", "esp[ií]rito santo", "rio de janeiro", "arraial do cabo", "s[aã]o paulo", "santa catarina",
        "arvoredo", "amazon reef", "florida", "florida keys", "bermuda", "brazilian province", "greater caribbean", "north carolina", "south carolina", "us east coast",
        "tropical western atlantic",
        "tropical eastern pacific", "eastern tropical pacific", "eastern pacific", "galap[aá]gos", "gulf of california",
        "baja california sur", "cabo pulmo", "la paz", "revillagigedo", "socorro island", "clipperton", "cocos island",
        "isla del coco", "malpelo", "gorgona", "gulf of panama", "pearl islands", "las perlas", "coiba", "gulf of chiriqu[ií]",
        "mexican pacific", "oaxaca", "nayarit", "jalisco", "ecuador\\w*", "machalilla", "golfo dulce", "papagayo", "tumbes",
      ],
    },
    {
      id: "out", label: "Fora da área",
      terms: [
        "uruguay\\w*", "argentin\\w*",
        "pacific", "indo-pacific", "indo-west pacific", "great barrier reef",
        "australia\\w*", "red sea", "mediterranean", "indian ocean", "philippine\\w*", "indonesia\\w*", "coral triangle",
        "hawai[i']?\\w*", "moorea", "french polynesia", "polynesia\\w*", "fiji", "japan\\w*", "okinawa", "maldiv\\w*",
        "seychelles", "chagos", "new caledonia", "papua new guinea", "solomon islands", "palau", "guam", "kenya\\w*",
        "madagascar", "mozambique", "south china sea", "taiwan\\w*", "malaysia\\w*", "thailand", "cape verde", "azores", "canary islands", "canaries", "west africa\\w*", "persian gulf",
        "arabian gulf", "eastern atlantic",
      ],
    },
    {
      id: "fun", label: "Funcional",
      terms: [
        "functional diversity", "functional richness", "functional evenness", "functional divergence",
        "functional dispersion", "functional redundancy", "functional vulnerability", "functional entit\\w*",
        "functional group\\w*", "functional trait\\w*", "functional role\\w*", "functional structure",
        "functional composition", "functional space", "functional originality", "functional uniqueness",
        "functional\\w*", "ecosystem function\\w*", "ecosystem service\\w*", "trait\\w*", "fric", "feve", "fdiv",
        "fdis", "cwm", "community-weighted mean\\w*", "rao", "trophic\\w*", "trophic level\\w*", "diet\\w*",
        "feeding", "guild\\w*", "herbivor\\w*", "planktivor\\w*", "piscivor\\w*", "invertivor\\w*", "carnivor\\w*",
        "omnivor\\w*", "corallivor\\w*", "detritivor\\w*", "spongivor\\w*", "browser\\w*", "grazer\\w*", "grazing",
        "browsing", "scraper\\w*", "excavator\\w*", "bite rate\\w*", "bites?", "bioerosion", "excretion",
        "nutrient\\w*", "productivity", "biomass production", "secondary production", "body size", "home range",
        "mobility", "schooling", "redundan\\w*",
      ],
    },
    {
      id: "met", label: "Método e escala",
      terms: [
        "underwater visual census\\w*", "visual census\\w*", "uvc", "belt transect\\w*", "transect\\w*",
        "point count\\w*", "bruvs?", "baited remote underwater video\\w*", "remote video", "video\\w*", "camera\\w*",
        "stable isotope\\w*", "isotop\\w*", "gut content\\w*", "stomach content\\w*", "otolith\\w*", "edna",
        "telemetry", "tagging", "survey\\w*", "sampl\\w*", "experiment\\w*", "caging", "exclusion",
        "meta-analys\\w*", "model\\w*", "database\\w*", "ontogen\\w*", "juvenile\\w*", "adult\\w*", "larva\\w*",
        "recruit\\w*", "settle\\w*", "size class\\w*", "length class\\w*", "depth\\w*", "mesophotic",
        "\\d+(?:[.,]\\d+)?\\s?(?:m2|m²|km2|km²|km|ha)", "sites?", "region\\w*", "scale\\w*",
        "spatial\\w*", "temporal\\w*", "long-term", "annual\\w*",
      ],
    },
    {
      id: "bio", label: "Biologia individual / comportamento",
      terms: [
        "behavio\\w*", "behaviou?r\\w*", "aggress\\w*", "territor\\w*", "courtship", "mating", "spawn\\w*",
        "reproductive success", "fecundity", "sex change", "sex ratio", "hermaphrodit\\w*", "eggs?", "nest\\w*",
        "parental care", "cleaning", "cleaner\\w*", "vigilance", "predator avoidance", "boldness", "personality",
        "growth rate\\w*", "condition factor", "physiolog\\w*", "metaboli\\w*", "parasit\\w*", "genetic\\w*",
        "population dynamics", "mortality", "survival", "age structure",
      ],
    },
    {
      id: "res", label: "Resultado",
      terms: [
        "significant\\w*", "non-significant", "not significant", "p\\s?(?:[<=>≤]|&lt;|&gt;)\\s?0?[.,]\\d+", "r2", "r²",
        "increas\\w*", "decreas\\w*", "declin\\w*", "los[st]\\w*", "higher", "lower", "greater", "fewer",
        "positive\\w*", "negative\\w*", "correlat\\w*", "associat\\w*", "driv\\w*", "explained", "explains", "no effect",
        "did not differ", "differed", "differences?", "shift\\w*",
      ],
    },
  ];

  const parts = GROUPS.map((g) => `(?<${g.id}>${[...g.terms].sort((a, b) => b.length - a.length).join("|")})`);
  const RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join("|")})(?![\\p{L}\\p{N}])`, "giu");

  function markNode(node) {
    const text = node.nodeValue;
    RE.lastIndex = 0;
    if (!RE.test(text)) return;
    RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0, m;
    while ((m = RE.exec(text))) {
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      const id = Object.keys(m.groups).find((k) => m.groups[k] !== undefined);
      const el = document.createElement("span");
      el.className = "hl hl-" + id;
      el.textContent = m[0];
      frag.appendChild(el);
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }

  function apply(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && n.parentElement.closest(".hl, script, style") ? NodeFilter.FILTER_REJECT
        : n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(markNode);
  }

  window.HL = { GROUPS, apply };
})();
