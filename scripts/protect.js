"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = process.cwd();

/*
 * Files permitted inside village folders.
 * Only these explicitly listed filenames can be protected.
 */
const VILLAGE_ALLOWED = new Set([
  "index.html",
  "market.html",
  "manifest.json",
  "sw.js",
  "apps.json",
  "search.js",
  "main.css",
  "styles.css",
  "app.js",
  "market.js",
  "market.css"
]);

/*
 * Root source files permitted for protection.
 */
const ROOT_ALLOWED = new Set([
  "index.html",
  "template.html",
  "app.js",
  "main.css",
  "styles.css",
  "search.js",
  "market.html",
  "market.js",
  "market.css",
  "manifest.json",
  "sw.js",
  "apps.json"
]);

function fail(message) {
  console.error(`PROTECTION ERROR: ${message}`);
  process.exit(1);
}

function isInsideRoot(target) {
  const relative = path.relative(ROOT, target);

  return (
    relative !== "" &&
    !relative.startsWith(`..${path.sep}`) &&
    relative !== ".." &&
    !path.isAbsolute(relative)
  );
}

/*
 * Validate a protection target.
 *
 * Village mode:
 *   village-folder/filename
 *
 * Root mode:
 *   filename
 */
function validateFile(target, mode) {
  if (typeof target !== "string" || !target.trim()) {
    fail("A target file path is empty or invalid.");
  }

  if (
    target.includes("\\") ||
    target.startsWith("/") ||
    target.includes("\0")
  ) {
    fail(`Unsafe path: ${target}`);
  }

  const segments = target.split("/");

  if (
    segments.some(segment =>
      !segment ||
      segment === "." ||
      segment === ".." ||
      segment.startsWith(".")
    )
  ) {
    fail(`Unsafe path segment: ${target}`);
  }

  if (mode === "village") {
    if (segments.length !== 2) {
      fail(
        `Village target must contain exactly two path segments: ${target}`
      );
    }

    if (!VILLAGE_ALLOWED.has(segments[1])) {
      fail(`Village file is not permitted: ${target}`);
    }
  } else if (mode === "root") {
    if (segments.length !== 1) {
      fail(
        `Root target must be a root-level filename: ${target}`
      );
    }

    if (!ROOT_ALLOWED.has(segments[0])) {
      fail(`Root file is not permitted: ${target}`);
    }
  } else {
    fail("Unknown protection mode.");
  }

  const absolute = path.resolve(ROOT, ...segments);

  if (!isInsideRoot(absolute)) {
    fail(`Target resolves outside the repository: ${target}`);
  }

  let current = ROOT;

  for (const segment of segments) {
    current = path.join(current, segment);

    let stat;

    try {
      stat = fs.lstatSync(current);
    } catch {
      fail(`Target does not exist: ${target}`);
    }

    if (stat.isSymbolicLink()) {
      fail(`Symbolic links are not permitted: ${target}`);
    }

    if (current !== absolute && !stat.isDirectory()) {
      fail(`A parent path is not a directory: ${target}`);
    }
  }

  const finalStat = fs.lstatSync(absolute);

  if (!finalStat.isFile()) {
    fail(`Target is not a regular file: ${target}`);
  }

  return absolute;
}

/*
 * Load the temporary protection manifest.
 *
 * Expected format:
 *
 * {
 *   "villages": 2,
 *   "files": [
 *     "village-one/index.html",
 *     "village-one/search.js",
 *     "village-two/apps.json"
 *   ]
 * }
 *
 * The villages property is optional.
 * There is no fixed files-per-village requirement.
 */
function loadTargetsFile(filename) {
  if (
    typeof filename !== "string" ||
    !filename ||
    filename.includes("\\") ||
    filename.startsWith("/") ||
    filename.includes("\0") ||
    filename.split("/").some(part =>
      !part ||
      part === "." ||
      part === ".." ||
      part.startsWith(".")
    )
  ) {
    fail("Invalid targets-file path.");
  }

  const absolute = path.resolve(ROOT, filename);

  if (!isInsideRoot(absolute)) {
    fail("Targets file must be inside the repository.");
  }

  let stat;

  try {
    stat = fs.lstatSync(absolute);
  } catch {
    fail(`Targets file not found: ${filename}`);
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    fail(
      "Targets file must be a regular, non-symlink file."
    );
  }

  let data;

  try {
    data = JSON.parse(
      fs.readFileSync(absolute, "utf8")
    );
  } catch (error) {
    fail(
      `Cannot parse targets JSON: ${error.message}`
    );
  }

  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray(data.files) ||
    data.files.length === 0
  ) {
    fail(
      "Targets JSON must contain a non-empty files array."
    );
  }

  if (
    data.villages !== undefined &&
    (
      !Number.isInteger(data.villages) ||
      data.villages <= 0
    )
  ) {
    fail(
      "Targets JSON villages value must be a positive integer."
    );
  }

  for (const file of data.files) {
    if (
      typeof file !== "string" ||
      !file.trim()
    ) {
      fail(
        "Targets JSON contains an empty or invalid file path."
      );
    }
  }

  return data.files;
}

/*
 * Read command-line arguments.
 */
function parseArguments() {
  const args = process.argv.slice(2);

  if (
    args.length === 2 &&
    args[0] === "--targets-file"
  ) {
    return {
      mode: "village",
      files: loadTargetsFile(args[1])
    };
  }

  if (
    args.length >= 2 &&
    args[0] === "--files"
  ) {
    return {
      mode: "root",
      files: args.slice(1)
    };
  }

  fail(
    "Usage: node scripts/protect.js --targets-file <file> OR node scripts/protect.js --files <file1> <file2> ..."
  );
}

/*
 * Reject duplicate targets.
 */
function ensureUnique(files) {
  const seen = new Set();

  for (const file of files) {
    if (seen.has(file)) {
      fail(`Duplicate target detected: ${file}`);
    }

    seen.add(file);
  }
}

/*
 * HTML minification.
 */
async function minifyHtml(source) {
  const { minify } = require("html-minifier-terser");

  return await minify(source, {
    collapseWhitespace: true,
    conservativeCollapse: false,
    removeComments: true,
    removeRedundantAttributes: true,
    removeEmptyAttributes: true,
    removeScriptTypeAttributes: true,
    removeStyleLinkTypeAttributes: true,
    removeOptionalTags: false,
    decodeEntities: true,
    keepClosingSlash: true,
    minifyCSS: true,
    minifyJS: true
  });
}

/*
 * CSS minification.
 */
function minifyCss(source) {
  const CleanCSS = require("clean-css");

  const result = new CleanCSS({
    level: {
      1: {
        all: true
      },
      2: {
        all: true,
        restructureRules: true,
        mergeMedia: true,
        mergeSemantically: true
      }
    },
    format: false
  }).minify(source);

  if (result.errors && result.errors.length) {
    fail(
      `CSS minification failed: ${result.errors.join("; ")}`
    );
  }

  if (typeof result.styles !== "string") {
    fail("CSS minification produced invalid output.");
  }

  return result.styles;
}

/*
 * JavaScript minification and obfuscation.
 *
 * sw.js is minified but not obfuscated.
 */
async function minifyJavaScript(source, filename) {
  const terser = require("terser");

  const result = await terser.minify(source, {
    ecma: 2022,

    compress: {
      passes: 3,
      drop_debugger: true,
      dead_code: true,
      booleans: true,
      conditionals: true,
      evaluate: true,
      sequences: true,
      unused: true
    },

    mangle: true,

    format: {
      comments: false,
      semicolons: true
    }
  });

  if (!result.code) {
    fail(
      `JavaScript minification produced empty output: ${filename}`
    );
  }

  if (filename === "sw.js") {
    return result.code;
  }

  const JavaScriptObfuscator = require(
    "javascript-obfuscator"
  );

  const obfuscated = JavaScriptObfuscator.obfuscate(
    result.code,
    {
      compact: true,
      simplify: true,
      identifierNamesGenerator: "hexadecimal",
      renameGlobals: false,
      stringArray: true,
      stringArrayEncoding: ["base64"],
      stringArrayThreshold: 0.75,
      rotateStringArray: true,
      shuffleStringArray: true,
      splitStrings: true,
      splitStringsChunkLength: 8,
      transformObjectKeys: true,
      unicodeEscapeSequence: false,
      controlFlowFlattening: false,
      deadCodeInjection: false,
      selfDefending: false,
      debugProtection: false,
      disableConsoleOutput: false,
      numbersToExpressions: false
    }
  );

  return obfuscated.getObfuscatedCode();
}

/*
 * JSON validation and minification.
 */
function minifyJson(source, filename) {
  let parsed;

  try {
    parsed = JSON.parse(source);
  } catch (error) {
    fail(
      `Invalid JSON in ${filename}: ${error.message}`
    );
  }

  return JSON.stringify(parsed);
}

/*
 * Protect one explicitly selected file.
 */
async function protectFile(relativePath, mode) {
  const absolutePath = validateFile(
    relativePath,
    mode
  );

  const original = fs.readFileSync(
    absolutePath,
    "utf8"
  );

  if (!original.trim()) {
    fail(`File is empty: ${relativePath}`);
  }

  const extension = path.extname(
    relativePath
  ).toLowerCase();

  const basename = path.basename(
    relativePath
  ).toLowerCase();

  let output;

  if (extension === ".html") {
    output = await minifyHtml(original);
  } else if (extension === ".css") {
    output = minifyCss(original);
  } else if (extension === ".js") {
    output = await minifyJavaScript(
      original,
      basename
    );
  } else if (extension === ".json") {
    output = minifyJson(
      original,
      relativePath
    );
  } else {
    fail(
      `Unsupported file type: ${relativePath}`
    );
  }

  /*
   * Ensure one physical line.
   */
  output = output.replace(/[\r\n]+/g, "");

  if (!output.trim()) {
    fail(
      `Protection produced an empty file: ${relativePath}`
    );
  }

  if (/[\r\n]/.test(output)) {
    fail(
      `Output contains line breaks: ${relativePath}`
    );
  }

  /*
   * Verify JSON before writing.
   */
  if (extension === ".json") {
    try {
      JSON.parse(output);
    } catch (error) {
      fail(
        `Protected JSON verification failed for ${relativePath}: ${error.message}`
      );
    }
  }

  /*
   * Write to a unique temporary file first.
   */
  const temporaryPath =
    `${absolutePath}.vidhwaan-${crypto.randomBytes(6).toString("hex")}.tmp`;

  try {
    fs.writeFileSync(
      temporaryPath,
      output,
      {
        encoding: "utf8",
        flag: "wx"
      }
    );

    const tempStat = fs.lstatSync(
      temporaryPath
    );

    if (
      tempStat.isSymbolicLink() ||
      !tempStat.isFile()
    ) {
      fail(
        `Temporary output is not a regular file: ${relativePath}`
      );
    }

    const verified = fs.readFileSync(
      temporaryPath,
      "utf8"
    );

    if (
      !verified ||
      /[\r\n]/.test(verified)
    ) {
      fail(
        `Temporary output verification failed: ${relativePath}`
      );
    }

    if (extension === ".json") {
      JSON.parse(verified);
    }

    /*
     * Replace the original only after validation.
     */
    fs.renameSync(
      temporaryPath,
      absolutePath
    );

  } catch (error) {
    try {
      if (fs.existsSync(temporaryPath)) {
        fs.unlinkSync(temporaryPath);
      }
    } catch {
      // Preserve the original processing error.
    }

    fail(
      `Could not write protected file ${relativePath}: ${error.message}`
    );
  }

  /*
   * Verify the final file.
   */
  const finalStat = fs.lstatSync(
    absolutePath
  );

  if (
    !finalStat.isFile() ||
    finalStat.isSymbolicLink()
  ) {
    fail(
      `Final file verification failed: ${relativePath}`
    );
  }

  const finalContent = fs.readFileSync(
    absolutePath,
    "utf8"
  );

  if (
    !finalContent.trim() ||
    /[\r\n]/.test(finalContent)
  ) {
    fail(
      `Final output is empty or contains line breaks: ${relativePath}`
    );
  }

  if (extension === ".json") {
    try {
      JSON.parse(finalContent);
    } catch (error) {
      fail(
        `Final JSON verification failed for ${relativePath}: ${error.message}`
      );
    }
  }

  console.log(
    `PROTECTED: ${relativePath}`
  );
}

/*
 * Main protection process.
 */
async function main() {
  const {
    mode,
    files
  } = parseArguments();

  ensureUnique(files);

  console.log(
    `Protection mode: ${mode}`
  );

  console.log(
    `Explicit targets: ${files.length}`
  );

  /*
   * Validate every target before modifying any file.
   */
  for (const file of files) {
    validateFile(file, mode);
  }

  console.log(
    "All protection targets validated."
  );

  /*
   * Protect only the files in the supplied list.
   */
  for (const file of files) {
    await protectFile(
      file,
      mode
    );
  }

  console.log(
    `SUCCESS: ${files.length} explicitly selected files protected.`
  );
}

main().catch(error => {
  console.error(
    "PROTECTION FAILED:",
    error
  );

  process.exit(1);
});