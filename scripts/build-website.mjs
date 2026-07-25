#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const sourceDir = path.resolve(root, process.env.CV_SOURCE_DIR || "overleaf");
const distDir = path.join(root, "website", "dist");
const assetsDir = path.join(distDir, "assets");
const execFileAsync = promisify(execFile);
const buildMetadata = await resolveBuildMetadata();

const infoTex = await fs.readFile(path.join(sourceDir, "data", "cv-info.tex"), "utf8");
const legacyContentTex = await readTextIfExists(path.join(sourceDir, "data", "cv-content.tex"));
const recordsTex = await readTextIfExists(path.join(sourceDir, "data", "cv-records.tex"));
if (!legacyContentTex && !recordsTex) {
  throw new Error(
    "Could not find a supported CV data source. Expected data/cv-content.tex or data/cv-records.tex",
  );
}
const evidence = JSON.parse(
  await fs.readFile(path.join(root, "website", "data", "evidence.json"), "utf8"),
);
const shortCvPdfAvailable = await fileExists(path.join(sourceDir, "cv-short.pdf"));
const longCvPdfAvailable = await fileExists(path.join(sourceDir, "cv-long.pdf"));

let macroTextValues = {};
let macroUrlValues = {};

const infoCommands = Object.fromEntries([
  ...[
    "CVFullName",
    "CVCitationName",
    "CVShortName",
    "CVEmailUA",
    "CVEmailIT",
    "CVEmailPersonal",
    "CVWebsite",
    "CVITWebsite",
    "CVScholarURL",
    "CVScholarID",
    "CVGithub",
    "CVGithubHandle",
    "CVLinkedIn",
    "CVLinkedInHandle",
    "CVResearchGate",
    "CVResearchGateHandle",
    "CVORCID",
    "CVORCIDURL",
    "CVCienciaID",
    "CVCurrentAffiliation",
    "CVMainResearchArea",
  ].map((name) => [name, extractNewCommand(infoTex, name)]),
  ...["CVPhDTitle", "CVMScTitle", "CVResearchSummitTitle"].map((name) => [
    name,
    extractOptionalNewCommand(infoTex, name),
  ]),
]);

macroTextValues = Object.fromEntries(
  Object.entries(infoCommands).map(([name, value]) => [name, latexToText(value)]),
);
macroUrlValues = Object.fromEntries(
  Object.entries(infoCommands).map(([name, value]) => [name, cleanUrl(latexToText(value))]),
);

const parsedContent = recordsTex ? parseRecordContent(recordsTex) : parseLegacyContent(legacyContentTex);
const cv = {
  person: {
    name: latexToText(infoCommands.CVFullName),
    shortName: latexToText(infoCommands.CVShortName),
    affiliation: latexToText(infoCommands.CVCurrentAffiliation),
    focus: latexToText(infoCommands.CVMainResearchArea),
    website: cleanUrl(latexToText(infoCommands.CVWebsite)),
    email: latexToText(infoCommands.CVEmailUA),
    profiles: [
      { label: "Instituto de Telecomunicacoes", url: cleanUrl(latexToText(infoCommands.CVITWebsite)) },
      { label: "Google Scholar", url: cleanUrl(latexToText(infoCommands.CVScholarURL)) },
      { label: "ORCID", url: cleanUrl(latexToText(infoCommands.CVORCIDURL)) },
      { label: "GitHub", url: cleanUrl(latexToText(infoCommands.CVGithub)) },
      { label: "LinkedIn", url: cleanUrl(latexToText(infoCommands.CVLinkedIn)) },
      { label: "ResearchGate", url: cleanUrl(latexToText(infoCommands.CVResearchGate)) },
    ],
  },
  ...parsedContent,
  evidence,
  downloads: {
    shortCvPdf: shortCvPdfAvailable,
    longCvPdf: longCvPdfAvailable,
  },
  build: buildMetadata,
};

validateCv(cv);

await fs.rm(distDir, { recursive: true, force: true });
await fs.mkdir(assetsDir, { recursive: true });
await fs.copyFile(path.join(sourceDir, "photo.jpg"), path.join(assetsDir, "photo.jpg"));
await copyIfExists(path.join(sourceDir, "cv-short.pdf"), path.join(assetsDir, "cv-short.pdf"));
await copyIfExists(path.join(sourceDir, "cv-long.pdf"), path.join(assetsDir, "cv-long.pdf"));
await fs.copyFile(path.join(root, "website", "src", "styles.css"), path.join(distDir, "styles.css"));
await fs.copyFile(path.join(root, "website", "src", "site.js"), path.join(distDir, "site.js"));
await fs.copyFile(path.join(root, "website", "src", "favicon.svg"), path.join(distDir, "favicon.svg"));
await fs.copyFile(path.join(root, "website", "src", "site.webmanifest"), path.join(distDir, "site.webmanifest"));
await fs.writeFile(path.join(assetsDir, "cv-data.json"), `${JSON.stringify(cv, null, 2)}\n`);
await fs.writeFile(path.join(distDir, "index.html"), renderPage(cv));

console.log(`Built website at ${path.relative(root, distDir)}/index.html from ${path.relative(root, sourceDir)}`);

async function readTextIfExists(file) {
  try {
    return await fs.readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return "";
    throw error;
  }
}

async function copyIfExists(from, to) {
  try {
    await fs.copyFile(from, to);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

async function fileExists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function extractNewCommand(source, name) {
  const declaration = new RegExp(
    `\\\\(?:newcommand|renewcommand|providecommand)\\*?\\s*\\{\\\\${name}\\}`,
  );
  const match = declaration.exec(source);
  if (!match) {
    throw new Error(`Could not find \\${name}`);
  }
  let index = match.index + match[0].length;
  while (/\s/.test(source[index])) index += 1;
  const parsed = parseGroup(source, index);
  return stripLeadingComment(parsed.content.trim());
}

function extractOptionalNewCommand(source, name) {
  try {
    return extractNewCommand(source, name);
  } catch (error) {
    if (error.message === `Could not find \\${name}`) return "";
    throw error;
  }
}

function parseGroup(source, openIndex) {
  if (source[openIndex] !== "{") {
    throw new Error(`Expected group at ${openIndex}`);
  }
  let depth = 0;
  const start = openIndex + 1;
  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];
    if (char === "%" && source[index - 1] !== "\\") {
      const newline = source.indexOf("\n", index);
      if (newline === -1) break;
      index = newline;
      continue;
    }
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return { content: source.slice(start, index), end: index + 1 };
      }
    }
  }
  throw new Error("Unbalanced braces in LaTeX source");
}

function stripLeadingComment(value) {
  return value.replace(/^\s*%\s*/, "").replace(/\s*%$/, "").trim();
}

function parseLegacyContent(source) {
  const introSource = extractNewCommand(source, "CVShortIntro");
  return {
    intro: latexToHtml(introSource),
    introText: latexToText(introSource),
    research: parseRubricEntries(extractNewCommand(source, "CVShortResearchExperience")),
    education: parseRubricEntries(extractNewCommand(source, "CVShortEducation")),
    training: parseRubricEntries(extractNewCommand(source, "CVShortTraining")),
    publications: parsePublications(extractNewCommand(source, "CVShortPublications")),
    skills: parseRubricEntries(extractNewCommand(source, "CVShortSkills")),
    activities: parseRubricEntries(extractNewCommand(source, "CVShortMisc")),
  };
}

function parseRecordContent(source) {
  const introSource = extractNewCommand(source, "CVShortProfileText");
  const projectSource = [
    extractNewCommand(source, "CVOngoingProjectData"),
    extractNewCommand(source, "CVCompletedProjectData"),
  ].join("\n");
  const publicationSource = [
    extractNewCommand(source, "CVJournalPublicationData"),
    extractNewCommand(source, "CVConferencePublicationData"),
    extractNewCommand(source, "CVOutreachPublicationData"),
  ].join("\n");

  const research = parseCommandCalls(projectSource, "CVProjectItem", 8).map((args) => {
    const [appointmentDates, , projectTitle, institution, funding, role] = args;
    return createTimelineEntry(
      appointmentDates,
      role,
      `\\emph{${projectTitle}}, ${institution}. Funding/reference: ${funding}.`,
    );
  });

  const education = parseCommandCalls(
    extractNewCommand(source, "CVEducationData"),
    "CVEducationItem",
    6,
  ).map((args) => {
    const [dates, degree, institution, grade, dissertation, note] = args;
    const details = [`${institution}.`];
    if (latexToText(grade)) details.push(`Final grade: ${grade}.`);
    if (latexToText(dissertation)) details.push(`Dissertation: \\emph{${dissertation}}.`);
    if (latexToText(note)) details.push(note);
    return createTimelineEntry(dates, degree, details.join(" "));
  });

  const training = parseCommandCalls(
    extractNewCommand(source, "CVTrainingData"),
    "CVTrainingItem",
    4,
  ).map((args) => {
    const [dates, title, institution, note] = args;
    const details = latexToText(note) ? `${institution} -- ${note}.` : `${institution}.`;
    return createTimelineEntry(dates, title, details);
  });

  const publications = parseCommandCalls(publicationSource, "CVPublicationItem", 1).map(
    ([item]) => publicationFromLatex(item),
  );

  const skills = [
    createCategoryEntry("Research", extractNewCommand(source, "CVResearchSkills")),
    createCategoryEntry("Languages", extractNewCommand(source, "CVLanguages")),
  ];

  const awards = parseCommandCalls(
    extractNewCommand(source, "CVAwardData"),
    "CVAwardItem",
    3,
  ).map(([dates, shortText]) => `\\textbf{${dates}}: ${shortText}`);
  const teaching = parseCommandCalls(
    extractNewCommand(source, "CVTeachingData"),
    "CVTeachingItem",
    4,
  ).map(([dates, title, context, note]) => `\\textbf{${dates}}: \\emph{${title}}, ${context}. ${note}`);
  const leadership = parseCommandCalls(
    extractNewCommand(source, "CVLeadershipData"),
    "CVLeadershipItem",
    3,
  ).map(([dates, role, organization]) => `\\textbf{${dates}}: ${role}, ${organization}.`);
  const reviewing = [
    ...parseCommandCalls(
      extractNewCommand(source, "CVJournalReviewData"),
      "CVReviewItem",
      2,
    ),
    ...parseCommandCalls(
      extractNewCommand(source, "CVConferenceReviewData"),
      "CVReviewItem",
      2,
    ),
  ].map(([dates, venue]) => `\\textbf{${dates}}: \\emph{${venue}}.`);
  const talks = parseCommandCalls(
    extractNewCommand(source, "CVTalkData"),
    "CVTalkItem",
    5,
  ).map(([dates, , , shortText]) => `\\textbf{${dates}}: ${shortText}`);
  const demonstrations = parseCommandCalls(
    extractNewCommand(source, "CVDemonstrationData"),
    "CVDemonstrationItem",
    5,
  ).map(([dates, title, location]) => `\\textbf{${dates}}: ${title}${latexToText(location) ? `, ${location}` : ""}.`);

  return {
    intro: latexToHtml(introSource),
    introText: latexToText(introSource),
    research,
    education,
    training,
    publications,
    skills,
    activities: [
      createActivityEntry("Awards", awards),
      createActivityEntry("Teaching", teaching),
      createActivityEntry("Leadership", leadership),
      createActivityEntry("Reviewing", reviewing),
      createActivityEntry("Activities", [...talks, ...demonstrations]),
    ],
  };
}

function parseCommandCalls(source, name, arity) {
  source = stripLatexComments(source);
  const calls = [];
  const needle = `\\${name}`;
  let cursor = 0;

  while (cursor < source.length) {
    const commandIndex = source.indexOf(needle, cursor);
    if (commandIndex === -1) break;
    let index = commandIndex + needle.length;
    if (/[A-Za-z@]/.test(source[index] || "")) {
      cursor = index;
      continue;
    }

    const args = [];
    for (let argument = 0; argument < arity; argument += 1) {
      index = skipLatexWhitespace(source, index);
      if (source[index] !== "{") {
        throw new Error(`Expected argument ${argument + 1} for \\${name} at ${index}`);
      }
      const parsed = parseGroup(source, index);
      args.push(parsed.content.trim());
      index = parsed.end;
    }
    calls.push(args);
    cursor = index;
  }

  return calls;
}

function stripLatexComments(source) {
  return source
    .split("\n")
    .map((line) => {
      for (let index = 0; index < line.length; index += 1) {
        if (line[index] !== "%") continue;
        let precedingBackslashes = 0;
        for (let cursor = index - 1; cursor >= 0 && line[cursor] === "\\"; cursor -= 1) {
          precedingBackslashes += 1;
        }
        if (precedingBackslashes % 2 === 0) return line.slice(0, index);
      }
      return line;
    })
    .join("\n");
}

function skipLatexWhitespace(source, start) {
  let index = start;
  while (index < source.length) {
    if (/\s/.test(source[index])) {
      index += 1;
      continue;
    }
    if (source[index] === "%") {
      const newline = source.indexOf("\n", index);
      return newline === -1 ? source.length : skipLatexWhitespace(source, newline + 1);
    }
    break;
  }
  return index;
}

function createTimelineEntry(dateSource, titleSource, summarySource) {
  const rawBody = `\\textbf{${titleSource}}, ${summarySource}`;
  return {
    date: latexToText(dateSource),
    title: latexToText(titleSource),
    text: latexToText(rawBody),
    summary: latexToHtml(summarySource),
    links: extractLinks(rawBody),
    bullets: splitLatexLines(summarySource),
  };
}

function createCategoryEntry(label, source) {
  return {
    date: label,
    title: label,
    text: latexToText(source),
    summary: latexToHtml(source),
    links: extractLinks(source),
    bullets: splitLatexLines(source),
  };
}

function createActivityEntry(label, lines) {
  const source = lines.filter(Boolean).join("\\par\n");
  return {
    date: label,
    title: label,
    text: latexToText(source),
    summary: latexToHtml(source),
    links: extractLinks(source),
    bullets: lines.map((line) => latexToText(line)).filter(Boolean),
  };
}

function parseRubricEntries(block) {
  const entries = [];
  const re = /\\entry\*\[([^\]]+)\]\s*([\s\S]*?)(?=\\entry\*\[|\\end\{rubric\}|$)/g;
  for (const match of block.matchAll(re)) {
    const date = latexToText(match[1]);
    const rawBody = match[2].trim();
    const categoryEntry = !/\d/.test(date);
    const title = categoryEntry ? date : extractFirstMacroText(rawBody, "textbf") || firstSentence(rawBody);
    const summarySource = categoryEntry ? rawBody : removeFirstMacro(rawBody, "textbf").replace(/^,\s*/, "").trim();
    entries.push({
      date,
      title,
      text: latexToText(rawBody),
      summary: latexToHtml(summarySource || rawBody),
      links: extractLinks(rawBody),
      bullets: splitLatexLines(summarySource || rawBody),
    });
  }
  return entries;
}

function parsePublications(block) {
  return block
    .split(/\\item\s+/)
    .slice(1)
    .map((item) => item.replace(/\\end\{list\}[\s\S]*$/, "").trim())
    .filter(Boolean)
    .map((item) => publicationFromLatex(item));
}

function publicationFromLatex(item) {
  const title = decodeLatex((item.match(/``([\s\S]*?)''/) || [])[1] || "");
  const venue = extractFirstMacroText(item, "emph");
  const doi = extractLinks(item).find((link) => link.url.includes("doi.org"));
  const year = (latexToText(item).match(/\b(20\d{2})\b/) || [])[1] || "";
  const status = /Submitted/i.test(item)
    ? "Submitted"
    : /forthcoming/i.test(item)
      ? "Forthcoming"
      : "Published";
  return {
    title,
    venue,
    year,
    status,
    html: latexToHtml(item),
    text: latexToText(item),
    doi,
  };
}

function extractFirstMacroText(source, macro) {
  const needle = `\\${macro}`;
  const start = source.indexOf(needle);
  if (start === -1) return "";
  const groupStart = source.indexOf("{", start + needle.length);
  if (groupStart === -1) return "";
  return latexToText(parseGroup(source, groupStart).content);
}

function removeFirstMacro(source, macro) {
  const needle = `\\${macro}`;
  const start = source.indexOf(needle);
  if (start === -1) return source;
  const groupStart = source.indexOf("{", start + needle.length);
  if (groupStart === -1) return source;
  const parsed = parseGroup(source, groupStart);
  return `${source.slice(0, start)}${source.slice(parsed.end)}`;
}

function extractLinks(source) {
  const links = [];
  let cursor = 0;
  while (cursor < source.length) {
    const hrefIndex = source.indexOf("\\href", cursor);
    if (hrefIndex === -1) break;
    const urlStart = source.indexOf("{", hrefIndex);
    if (urlStart === -1) break;
    const urlGroup = parseGroup(source, urlStart);
    let labelStart = urlGroup.end;
    while (/\s/.test(source[labelStart])) labelStart += 1;
    if (source[labelStart] !== "{") break;
    const labelGroup = parseGroup(source, labelStart);
    links.push({
      label: latexToText(labelGroup.content),
      url: cleanUrl(latexToText(urlGroup.content)),
    });
    cursor = labelGroup.end;
  }
  return links;
}

function splitLatexLines(source) {
  return source
    .split(/\\par|\\\\/)
    .map((line) => latexToText(line).trim())
    .filter(Boolean);
}

function firstSentence(source) {
  return latexToText(source).split(".")[0].trim();
}

function latexToHtml(source) {
  let value = replaceInfoMacros(source);
  assertNoUnresolvedCvMacros(value);
  value = value.replace(/\r/g, "");
  value = value.replace(/(^|\n)\s*%.*(?=\n|$)/g, "\n");
  value = replaceHrefMacros(value);
  for (const [macro, tag] of [
    ["textbf", "strong"],
    ["emph", "em"],
    ["texttt", "code"],
  ]) {
    value = replaceSingleGroupMacro(value, macro, (inner) => `<${tag}>${latexToHtml(inner)}</${tag}>`);
  }
  value = replaceSingleGroupMacro(value, "textsuperscript", (inner) => `<sup>${latexToHtml(inner)}</sup>`);
  value = replaceSingleGroupMacro(value, "MakeUppercase", (inner) => latexToText(inner).toUpperCase());
  value = replaceSingleGroupMacro(value, "CVTodo", (inner) => `<span class="todo">TODO: ${latexToHtml(inner)}</span>`);
  value = value.replace(/\\begin\{[^}]+\}|\\end\{[^}]+\}/g, "");
  value = value.replace(/\\makerubrichead\{[^}]+\}/g, "");
  value = value.replace(/\\section\{([^}]+)\}|\\subsection\{([^}]+)\}|\\subsubsection\{([^}]+)\}/g, "");
  value = value.replace(/\\\\/g, "<br>");
  value = value.replace(/\\par\b/g, "<br>");
  value = decodeLatex(value);
  value = value.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]+\])?/g, "");
  value = value.replace(/[{}]/g, "");
  value = value.replace(/\s*<br>\s*/g, "<br>");
  value = value.replace(/[ \t]+/g, " ");
  value = value.replace(/\n+/g, " ");
  return value.trim();
}

function latexToText(source) {
  let value = replaceInfoMacros(source);
  assertNoUnresolvedCvMacros(value);
  value = value.replace(/\r/g, "");
  value = replaceHrefMacros(value, (_url, label) => latexToText(label));
  for (const macro of ["textbf", "emph", "texttt", "textsuperscript", "MakeUppercase", "CVTodo"]) {
    value = replaceSingleGroupMacro(value, macro, (inner) => latexToText(inner));
  }
  value = value.replace(/\\begin\{[^}]+\}|\\end\{[^}]+\}/g, "");
  value = value.replace(/\\section\{([^}]+)\}|\\subsection\{([^}]+)\}|\\subsubsection\{([^}]+)\}/g, "$1$2$3");
  value = value.replace(/\\\\/g, " ");
  value = value.replace(/\\par\b/g, " ");
  value = decodeLatex(value).replace(/&amp;/g, "&");
  value = value.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]+\])?/g, "");
  value = value.replace(/[{}]/g, "");
  return value.replace(/\s+/g, " ").trim();
}

function replaceInfoMacros(source) {
  let value = source;
  for (const [name, text] of Object.entries(macroTextValues)) {
    value = value.replace(new RegExp(`\\\\${name}(?:\\{\\})?`, "g"), text);
  }
  return value;
}

function assertNoUnresolvedCvMacros(source) {
  const unresolved = (source.match(/\\CV[A-Za-z@]+/g) || []).filter(
    (macro) => macro !== "\\CVTodo",
  );
  if (unresolved.length) {
    throw new Error(`Unresolved CV macros: ${[...new Set(unresolved)].join(", ")}`);
  }
}

function replaceHrefMacros(source, replacement) {
  let value = source;
  let cursor = 0;
  while (cursor < value.length) {
    const hrefIndex = value.indexOf("\\href", cursor);
    if (hrefIndex === -1) break;
    const urlStart = value.indexOf("{", hrefIndex);
    if (urlStart === -1) break;
    const urlGroup = parseGroup(value, urlStart);
    let labelStart = urlGroup.end;
    while (/\s/.test(value[labelStart])) labelStart += 1;
    if (value[labelStart] !== "{") break;
    const labelGroup = parseGroup(value, labelStart);
    const url = cleanUrl(latexToText(urlGroup.content));
    const label = labelGroup.content;
    const next = replacement
      ? replacement(url, label)
      : `<a href="${escapeAttribute(url)}" target="_blank" rel="noopener">${latexToHtml(label)}</a>`;
    value = `${value.slice(0, hrefIndex)}${next}${value.slice(labelGroup.end)}`;
    cursor = hrefIndex + next.length;
  }
  return value;
}

function replaceSingleGroupMacro(source, macro, replacement) {
  let value = source;
  let cursor = 0;
  while (cursor < value.length) {
    const macroIndex = value.indexOf(`\\${macro}`, cursor);
    if (macroIndex === -1) break;
    const groupStart = value.indexOf("{", macroIndex + macro.length + 1);
    if (groupStart === -1) break;
    const group = parseGroup(value, groupStart);
    const next = replacement(group.content);
    value = `${value.slice(0, macroIndex)}${next}${value.slice(group.end)}`;
    cursor = macroIndex + next.length;
  }
  return value;
}

function cleanUrl(value) {
  return value.replace(/\\&/g, "&").replace(/&amp;/g, "&").replace(/\\_/g, "_").replace(/\s+/g, "");
}

function decodeLatex(source) {
  let value = source;
  const acute = {
    a: "\u00e1",
    e: "\u00e9",
    i: "\u00ed",
    o: "\u00f3",
    u: "\u00fa",
    A: "\u00c1",
    E: "\u00c9",
    I: "\u00cd",
    O: "\u00d3",
    U: "\u00da",
  };
  const circumflex = {
    a: "\u00e2",
    e: "\u00ea",
    i: "\u00ee",
    o: "\u00f4",
    u: "\u00fb",
    A: "\u00c2",
    E: "\u00ca",
    I: "\u00ce",
    O: "\u00d4",
    U: "\u00db",
  };
  const tilde = { a: "\u00e3", o: "\u00f5", A: "\u00c3", O: "\u00d5" };
  const umlaut = {
    a: "\u00e4",
    e: "\u00eb",
    i: "\u00ef",
    o: "\u00f6",
    u: "\u00fc",
    A: "\u00c4",
    E: "\u00cb",
    I: "\u00cf",
    O: "\u00d6",
    U: "\u00dc",
  };
  value = value.replace(/\\'([A-Za-z])/g, (_, char) => acute[char] || char);
  value = value.replace(/\\"([A-Za-z])/g, (_, char) => umlaut[char] || char);
  value = value.replace(/\\\^([A-Za-z])/g, (_, char) => circumflex[char] || char);
  value = value.replace(/\\~([A-Za-z])/g, (_, char) => tilde[char] || char);
  value = value.replace(/\\c\{c\}/g, "\u00e7").replace(/\\c\{C\}/g, "\u00c7");
  value = value.replace(/\\&/g, "&amp;");
  value = value.replace(/\\_/g, "_");
  value = value.replace(/\\%/g, "%");
  value = value.replace(/---/g, "\u2014").replace(/--/g, "\u2013");
  value = value.replace(/``/g, "\u201c").replace(/''/g, "\u201d");
  value = value.replace(/\\textordmasculine/g, "\u00ba");
  value = value.replace(/\\LaTeX/g, "LaTeX");
  value = value.replace(/~/g, " ");
  value = value.replace(/%/g, "");
  return value;
}

function renderPage(data) {
  const projectHighlights = evidenceById(data, [
    "6g-path-cordis",
    "safexcity-it",
    "route25-it-project",
    "power-it",
  ]);
  const projectOutputs = evidenceById(data, [
    "6g-path-aveiro-trial",
    "route25-best-demo-it",
    "portugal-smart-cities-linkedin",
  ]);
  const recognitionHighlights = evidenceById(data, [
    "ieee-thesis-award",
    "ieee-portugal-awards-2024",
    "it-awards-group",
    "cmu-visiting-student",
    "cmu-info-session",
  ]);
  const disseminationHighlights = evidenceById(data, [
    "linkedin-kit-guest-lecture",
    "rtcm-36-seminar",
    "smart-cities-photo-gallery",
    "cscrb-mova-record",
    "movatv",
  ]);
  const awardActivity = activityByLabel(data, "Awards");
  const teachingActivity = activityByLabel(data, "Teaching");
  const leadershipActivity = activityByLabel(data, "Leadership");
  const reviewingActivity = activityByLabel(data, "Reviewing");
  const activitiesActivity = activityByLabel(data, "Activities");
  const footer = renderFooter(data.build);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeAttribute(data.introText)}">
  <title>${escapeHtml(data.person.name)} | CV</title>
  <link rel="canonical" href="${escapeAttribute(data.person.website)}">
  <link rel="icon" href="./favicon.svg" type="image/svg+xml">
  <link rel="mask-icon" href="./favicon.svg" color="#b3261e">
  <link rel="manifest" href="./site.webmanifest">
  <meta name="theme-color" content="#151719">
  <link rel="stylesheet" href="./styles.css">
  <script defer src="./site.js"></script>
  <script type="application/ld+json">${JSON.stringify(personSchema(data))}</script>
</head>
<body>
  <a class="skip-link" href="#main">Skip to content</a>
  <header class="site-header" data-site-header>
    <a class="brand" href="#top">${escapeHtml(data.person.shortName)}</a>
    <nav aria-label="Main navigation">
      <a href="#projects">Projects</a>
      <a href="#timeline">Timeline</a>
      <a href="#publications">Publications</a>
      <a href="#recognition">Recognition</a>
      <a href="#contact">Contact</a>
    </nav>
  </header>

  <main id="main">
    <section id="top" class="profile-hero">
      <div class="hero-media" aria-label="Portrait of ${escapeAttribute(data.person.name)}"></div>
      <div class="hero-content">
        <p class="eyebrow">Ph.D. student and researcher</p>
        <h1>${escapeHtml(data.person.name)}</h1>
        <p class="affiliation">${escapeHtml(data.person.affiliation)}</p>
        <p class="intro">${data.intro}</p>
        ${renderHeroActions(data)}
      </div>
    </section>

    <section class="focus-strip" aria-label="Research focus">
      <div>
        <span>Research focus</span>
        <strong>${escapeHtml(data.person.focus)}</strong>
      </div>
      <div>
        <span>Current program</span>
        <strong>MAP-i Ph.D. in Informatics</strong>
      </div>
      <div>
        <span>Core methods</span>
        <strong>V2X, mixed reality, edge services, cooperative perception</strong>
      </div>
    </section>

    <section id="projects" class="section-block">
      <div class="section-heading">
        <p class="eyebrow">Research projects</p>
        <h2>Projects contributed to</h2>
      </div>
      <div class="feature-grid">
        ${projectHighlights.map(renderFeatureCard).join("")}
      </div>
      <div class="subsection-heading">
        <p class="eyebrow">Selected outputs</p>
        <h3>Field trials, demos and public project news</h3>
      </div>
      <div class="highlight-list">
        ${projectOutputs.map(renderHighlightRow).join("")}
      </div>
    </section>

    <section id="timeline" class="section-block timeline-layout">
      <div class="section-heading sticky-heading">
        <p class="eyebrow">Timeline</p>
        <h2>Research and education</h2>
      </div>
      <div class="timeline-columns">
        <div>
          <h3>Research roles</h3>
          ${data.research.map(renderTimelineEntry).join("")}
        </div>
        <div>
          <h3>Education</h3>
          ${data.education.map(renderTimelineEntry).join("")}
        </div>
      </div>
    </section>

    <section id="publications" class="section-block">
      <div class="section-heading">
        <p class="eyebrow">Scientific production</p>
        <h2>Publications</h2>
      </div>
      <div class="publication-list">
        ${data.publications.map(renderPublication).join("")}
      </div>
    </section>

    <section id="recognition" class="section-block recognition-section">
      <div class="section-heading">
        <p class="eyebrow">Recognition and service</p>
        <h2>Awards, teaching and community work</h2>
      </div>
      <div class="compact-grid">
        ${renderActivity("Awards", awardActivity)}
        ${renderActivity("Teaching", teachingActivity)}
        ${renderActivity("Leadership", leadershipActivity)}
        ${renderActivity("Reviewing", reviewingActivity)}
        ${renderActivity("Activities", activitiesActivity)}
      </div>
      <div class="subsection-heading">
        <p class="eyebrow">Highlights</p>
        <h3>Publicly documented milestones</h3>
      </div>
      <div class="highlight-list">
        ${recognitionHighlights.map(renderHighlightRow).join("")}
      </div>
    </section>

    <section class="section-block">
      <div class="section-heading">
        <p class="eyebrow">Teaching and dissemination</p>
        <h2>Talks, demos and community media</h2>
      </div>
      <div class="update-grid">
        ${disseminationHighlights.map(renderUpdateCard).join("")}
      </div>
    </section>

    <section id="contact" class="section-block contact-band">
      <div>
        <p class="eyebrow">Contact</p>
        <h2>For research, collaboration and talks</h2>
        <p>The public website intentionally uses professional channels only. Phone number and home address are not published here.</p>
      </div>
      <div class="contact-links">
        <a href="mailto:${escapeAttribute(data.person.email)}">${escapeHtml(data.person.email)}</a>
        ${data.person.profiles.map((profile) => `<a href="${escapeAttribute(profile.url)}" target="_blank" rel="noopener">${escapeHtml(profile.label)}</a>`).join("")}
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <span>Generated from the shared LaTeX CV source.</span>
    ${footer}
  </footer>
</body>
</html>`;
}

function activityByLabel(data, label) {
  return data.activities.find((entry) => entry.date === label || entry.title === label);
}

function evidenceById(data, ids) {
  return ids.map((id) => data.evidence.find((item) => item.id === id)).filter(Boolean);
}

function renderHeroActions(data) {
  const links = [];
  if (data.downloads.shortCvPdf) {
    links.push(`<a class="button primary" href="./assets/cv-short.pdf">Short CV PDF</a>`);
  }
  if (data.downloads.longCvPdf) {
    links.push(`<a class="button secondary" href="./assets/cv-long.pdf">Long CV PDF</a>`);
  }
  links.push(`<a class="button ghost" href="mailto:${escapeAttribute(data.person.email)}">Email</a>`);
  return `<div class="action-row">${links.join("")}</div>`;
}

function renderFeatureCard(item) {
  return `<article class="feature-card">
    <div class="card-meta">
      <span>${escapeHtml(displayKind(item.kind))}</span>
      <span>${escapeHtml(item.source)}</span>
    </div>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.summary)}</p>
    <a href="${escapeAttribute(item.url)}" target="_blank" rel="noopener">Open link</a>
  </article>`;
}

function renderTimelineEntry(entry) {
  return `<article class="timeline-entry">
    <time>${escapeHtml(entry.date)}</time>
    <div>
      <h4>${escapeHtml(entry.title)}</h4>
      <p>${entry.summary}</p>
    </div>
  </article>`;
}

function renderPublication(publication) {
  return `<article class="publication-item">
    <div class="publication-year">${escapeHtml(publication.year || publication.status)}</div>
    <div>
      <h3>${escapeHtml(publication.title || "Untitled publication")}</h3>
      <p>${publication.html}</p>
    </div>
  </article>`;
}

function renderActivity(label, entry) {
  if (!entry) return "";
  return `<article class="compact-card">
    <h3>${escapeHtml(label)}</h3>
    <ul>${entry.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("")}</ul>
  </article>`;
}

function renderUpdateCard(item) {
  return `<article class="update-card">
    <div class="card-meta">
      <span>${escapeHtml(displayKind(item.kind))}</span>
      <span>${escapeHtml(item.source)}</span>
    </div>
    <h3>${escapeHtml(item.title)}</h3>
    <p>${escapeHtml(item.summary)}</p>
    <a href="${escapeAttribute(item.url)}" target="_blank" rel="noopener">Open update</a>
  </article>`;
}

function renderHighlightRow(item) {
  const tags = renderTags(item.tags);
  return `<article class="highlight-row">
    <div>
      <h3>${escapeHtml(item.title)}</h3>
      <p>${escapeHtml(item.summary)}</p>
      ${tags}
    </div>
    <a href="${escapeAttribute(item.url)}" target="_blank" rel="noopener">${escapeHtml(item.source)}</a>
  </article>`;
}

function displayKind(kind) {
  return (
    {
      social: "public update",
      source: "public source",
    }[kind] || kind
  );
}

function renderTags(tags) {
  const visibleTags = tags.filter((tag) => tag.toLowerCase() !== "linkedin");
  if (!visibleTags.length) return "";
  return `<div class="tag-row">${visibleTags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div>`;
}

async function resolveBuildMetadata() {
  const timestamp =
    normalizeTimestamp(process.env.CV_BUILD_TIMESTAMP) ||
    normalizeTimestamp(process.env.SOURCE_DATE_EPOCH) ||
    normalizeTimestamp(await gitOutput(["log", "-1", "--format=%cI"])) ||
    new Date().toISOString();
  const rawCommit = (
    process.env.CV_BUILD_COMMIT ||
    process.env.GITHUB_SHA ||
    (await gitOutput(["rev-parse", "--short=12", "HEAD"]))
  ).trim();
  const commit = rawCommit ? rawCommit.slice(0, 12) : "";

  return {
    timestamp,
    source: process.env.CV_BUILD_SOURCE || (process.env.GITHUB_ACTIONS ? "GitHub Pages" : "local build"),
    commit,
    commitUrl: process.env.CV_BUILD_COMMIT_URL || githubCommitUrl(commit),
    buildUrl: process.env.CV_BUILD_URL || githubRunUrl(),
  };
}

async function gitOutput(args) {
  try {
    const { stdout } = await execFileAsync("git", args, { cwd: root });
    return stdout.trim();
  } catch {
    return "";
  }
}

function normalizeTimestamp(value) {
  if (!value) return "";
  const trimmed = String(value).trim();
  const date = /^\d+$/.test(trimmed) ? new Date(Number(trimmed) * 1000) : new Date(trimmed);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function githubCommitUrl(commit) {
  if (!commit || !process.env.GITHUB_SERVER_URL || !process.env.GITHUB_REPOSITORY) return "";
  return `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/commit/${commit}`;
}

function githubRunUrl() {
  if (!process.env.GITHUB_SERVER_URL || !process.env.GITHUB_REPOSITORY || !process.env.GITHUB_RUN_ID) return "";
  return `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
}

function renderFooter(build) {
  const source = build.buildUrl
    ? `<a href="${escapeAttribute(build.buildUrl)}" target="_blank" rel="noopener">${escapeHtml(build.source)}</a>`
    : escapeHtml(build.source);
  const commit = build.commit
    ? ` · ${
        build.commitUrl
          ? `<a href="${escapeAttribute(build.commitUrl)}" target="_blank" rel="noopener">commit ${escapeHtml(build.commit)}</a>`
          : `commit ${escapeHtml(build.commit)}`
      }`
    : "";

  return `<span>Updated <time datetime="${escapeAttribute(build.timestamp)}">${escapeHtml(formatTimestamp(build.timestamp))}</time> · ${source}${commit}</span>`;
}

function formatTimestamp(value) {
  return `${new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(new Date(value))} UTC`;
}

function validateCv(data) {
  const errors = [];
  for (const [field, value] of Object.entries({
    name: data.person.name,
    shortName: data.person.shortName,
    affiliation: data.person.affiliation,
    email: data.person.email,
    intro: data.introText,
  })) {
    if (!String(value || "").trim()) errors.push(`Missing required CV field: ${field}`);
  }
  for (const section of ["research", "education", "training", "publications", "skills", "activities"]) {
    if (!Array.isArray(data[section]) || data[section].length === 0) {
      errors.push(`CV section is empty: ${section}`);
    }
  }
  const untitledPublications = data.publications.filter((publication) => !publication.title);
  if (untitledPublications.length) {
    errors.push(`${untitledPublications.length} publication(s) have no parsed title`);
  }
  for (const label of ["Awards", "Teaching", "Leadership", "Reviewing", "Activities"]) {
    const entry = data.activities.find((activity) => activity.date === label);
    if (!entry || entry.bullets.length === 0) errors.push(`CV activity is empty: ${label}`);
  }
  const unresolvedMacros = JSON.stringify(data).match(/\\CV[A-Za-z@]+/g) || [];
  if (unresolvedMacros.length) {
    errors.push(`Unresolved CV macros: ${[...new Set(unresolvedMacros)].join(", ")}`);
  }
  if (errors.length) {
    throw new Error(`CV validation failed:\n- ${errors.join("\n- ")}`);
  }
}

function personSchema(data) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: data.person.name,
    email: data.person.email,
    affiliation: {
      "@type": "Organization",
      name: "Instituto de Telecomunicacoes",
    },
    url: macroUrlValues.CVWebsite,
    sameAs: data.person.profiles.map((profile) => profile.url),
    knowsAbout: data.person.focus.split(",").map((item) => item.trim()),
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}
