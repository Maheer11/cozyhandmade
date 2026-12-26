// Region names for the Subscribers page, by country and ISO 3166-2 code (the
// part after the dash). Ireland, the UK, Nigeria and the US only; for anywhere
// else the page shows just the country.

const REGIONS: Record<string, Record<string, string>> = {
  IE: {
    C: "Connacht", L: "Leinster", M: "Munster", U: "Ulster",
    CE: "Clare", CN: "Cavan", CO: "Cork", CW: "Carlow", D: "Dublin", DL: "Donegal", G: "Galway",
    KE: "Kildare", KK: "Kilkenny", KY: "Kerry", LD: "Longford", LH: "Louth", LK: "Limerick",
    LM: "Leitrim", LS: "Laois", MH: "Meath", MN: "Monaghan", MO: "Mayo", OY: "Offaly",
    RN: "Roscommon", SO: "Sligo", TA: "Tipperary", WD: "Waterford", WH: "Westmeath",
    WW: "Wicklow", WX: "Wexford",
  },
  GB: { ENG: "England", NIR: "Northern Ireland", SCT: "Scotland", WLS: "Wales" },
  NG: {
    AB: "Abia", AD: "Adamawa", AK: "Akwa Ibom", AN: "Anambra", BA: "Bauchi", BE: "Benue",
    BO: "Borno", BY: "Bayelsa", CR: "Cross River", DE: "Delta", EB: "Ebonyi", ED: "Edo",
    EK: "Ekiti", EN: "Enugu", FC: "Abuja", GO: "Gombe", IM: "Imo", JI: "Jigawa", KD: "Kaduna",
    KE: "Kebbi", KN: "Kano", KO: "Kogi", KT: "Katsina", KW: "Kwara", LA: "Lagos",
    NA: "Nasarawa", NI: "Niger State", OG: "Ogun", ON: "Ondo", OS: "Osun", OY: "Oyo",
    PL: "Plateau", RI: "Rivers", SO: "Sokoto", TA: "Taraba", YO: "Yobe", ZA: "Zamfara",
  },
  US: {
    AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
    CT: "Connecticut", DE: "Delaware", DC: "Washington DC", FL: "Florida", GA: "Georgia",
    HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas",
    KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts",
    MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana",
    NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
    NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma",
    OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
    SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
    VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  },
};

const countries = new Intl.DisplayNames(["en-IE"], { type: "region", fallback: "none" });

function countryName(code: string): string | null {
  try {
    return countries.of(code) ?? null;
  } catch {
    return null; // not a valid code
  }
}

/** "Lagos, Nigeria", "France", or null when nothing was recorded. */
export function locationLabel(country: string | null | undefined, region: string | null | undefined): string | null {
  const name = country ? countryName(country) : null;
  if (!country || !name) return null;
  const regionName = region ? REGIONS[country]?.[region] : undefined;
  return regionName ? `${regionName}, ${name}` : name;
}
