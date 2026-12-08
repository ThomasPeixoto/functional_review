/* Keyword highlighting for the validation app.
 * Purely lexical (does not use the model's answers), so the blind screening stays blind.
 * window.HL.mark(escapedHtml) wraps matched terms in <mark class="hl hl-<group>">.
 * Edit GROUPS to add terms; longer phrases win over shorter ones.
 */
(function () {
  "use strict";

  const GROUPS = [
    {
      id: "wa", label: "Atlântico Ocidental",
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
      ],
    },
    {
      id: "out", label: "Fora da área",
      terms: [
        "uruguay\\w*", "argentin\\w*",
        "pacific", "indo-pacific", "indo-west pacific", "eastern pacific", "tropical eastern pacific", "great barrier reef",
        "australia\\w*", "red sea", "mediterranean", "indian ocean", "philippine\\w*", "indonesia\\w*", "coral triangle",
        "hawai[i']?\\w*", "moorea", "french polynesia", "polynesia\\w*", "fiji", "japan\\w*", "okinawa", "maldiv\\w*",
        "seychelles", "chagos", "new caledonia", "papua new guinea", "solomon islands", "palau", "guam", "kenya\\w*",
        "madagascar", "mozambique", "south china sea", "taiwan\\w*", "malaysia\\w*", "thailand", "galap[aá]gos",
        "gulf of california", "cape verde", "azores", "canary islands", "canaries", "west africa\\w*", "persian gulf",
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
      id: "res", label: "Resultado",
      terms: [
        "significant\\w*", "non-significant", "not significant", "p\\s?(?:[<=>≤]|&lt;|&gt;)\\s?0?[.,]\\d+", "r2", "r²",
        "increas\\w*", "decreas\\w*", "declin\\w*", "los[st]\\w*", "higher", "lower", "greater", "fewer",
        "positive\\w*", "negative\\w*", "correlat\\w*", "associat\\w*", "driv\\w*", "explained", "explains", "no effect",
        "did not differ", "differed", "differences?", "shift\\w*",
      ],
    },
  ];

  // One regex; each group is a named capture. Within a group, longer alternatives first.
  const parts = GROUPS.map((g) => {
    const alts = [...g.terms].sort((a, b) => b.length - a.length).join("|");
    return `(?<${g.id}>${alts})`;
  });
  // Word boundaries that work with accented letters.
  const RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join("|")})(?![\\p{L}\\p{N}])`, "giu");

  // Works on text that is already HTML-escaped and contains no tags.
  function mark(escaped) {
    if (!escaped) return escaped;
    return escaped.replace(RE, (m, ...args) => {
      const groups = args[args.length - 1];
      const id = Object.keys(groups).find((k) => groups[k] !== undefined);
      return `<mark class="hl hl-${id}">${m}</mark>`;
    });
  }

  window.HL = { GROUPS, mark };
})();
