
/* =========================================================
   ANDHRA PRADESH VILLAGES
   SEARCH.JS
========================================================= */

/* =========================================================
   ELEMENTS
========================================================= */

const form = document.getElementById("searchForm");
const input = document.getElementById("searchInput");
const button = document.getElementById("searchButton");
const results = document.getElementById("results");
const status = document.getElementById("statusArea");
const empty = document.getElementById("emptyState");

/* =========================================================
   DATA
========================================================= */

let villages = [];

const DATABASE_FILE = "0166737256.json";

const DATABASE_FIELDS = [
    "s",
    "d",
    "m",
    "n",
    "p",
    "i",
    "l",
    "t",
    "o"
];

/* =========================================================
   DECODE COMPRESSED JSON
========================================================= */

function decodeVillageDatabase(database) {

    if (
        !database ||
        typeof database !== "object" ||
        !Array.isArray(database.fields) ||
        !Array.isArray(database.data)
    ) {
        throw new Error(
            `${DATABASE_FILE} must contain fields and data arrays.`
        );
    }

    if (
        JSON.stringify(database.fields) !==
        JSON.stringify(DATABASE_FIELDS)
    ) {
        throw new Error(
            "Village database fields do not match the expected format."
        );
    }

    if (database.data.length === 0) {
        throw new Error("Village database contains no records.");
    }

    const decoded = database.data.map((row, index) => {

        if (
            !Array.isArray(row) ||
            row.length !== DATABASE_FIELDS.length
        ) {
            throw new Error(
                `Invalid village data row at position ${index + 1}.`
            );
        }

        const village = {};

        DATABASE_FIELDS.forEach((field, fieldIndex) => {
            village[field] = row[fieldIndex];
        });

        return village;

    });

    return decoded;

}

/* =========================================================
   LOAD JSON
========================================================= */

async function loadVillages() {

    try {

        const response = await fetch(
            DATABASE_FILE,
            {
                cache: "no-store"
            }
        );

        if (!response.ok) {

            throw new Error(
                `Failed to load ${DATABASE_FILE}: HTTP ${response.status}`
            );

        }

        const database = await response.json();

        villages = decodeVillageDatabase(database);

        validateVillageRecords();

        console.log(
            `Loaded ${villages.length} Andhra Pradesh villages.`
        );

    }

    catch (error) {

        console.error(error);

        villages = [];

        status.textContent =
            "Unable to load Andhra Pradesh village database. Please try again later.";

    }

}

/* =========================================================
   VALIDATE VILLAGE RECORDS
========================================================= */

function validateVillageRecords() {

    const nationalIds = new Set();

    for (let index = 0; index < villages.length; index++) {

        const village = villages[index];

        for (const field of DATABASE_FIELDS) {

            if (
                village[field] === undefined ||
                village[field] === null ||
                String(village[field]).trim() === ""
            ) {

                throw new Error(
                    `Missing ${field} in village record ${index + 1}.`
                );

            }

        }

        if (
            !/^\d+$/.test(String(village.o)) ||
            Number(village.o) < 1
        ) {

            throw new Error(
                `Invalid national ID in village record ${index + 1}.`
            );

        }

        const nationalId = String(village.o);

        if (nationalIds.has(nationalId)) {

            throw new Error(
                `Duplicate national village ID: ${nationalId}`
            );

        }

        nationalIds.add(nationalId);

    }

}

/* =========================================================
   FOLDER NAME
   Must exactly match villages.yml.
   Village name + national ID (o).
========================================================= */

function normalizeFolderName(village) {

    return String(village)
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[^\w]/g, "");

}

function folderName(village) {

    return (
        normalizeFolderName(village.n) +
        String(village.o)
    );

}

/* =========================================================
   DESCRIPTION
========================================================= */

function description(
    village,
    pincode,
    mandal,
    district
) {

    return `${village} village is located in ${mandal} Sub-district, ${district} District, Andhra Pradesh, India. Digital village portal for ${village} (${pincode}), Andhra Pradesh. Access Vidhwaan apps, government services, education, emergency contacts, marketplace, employment opportunities and community resources in one place.`;

}

/* =========================================================
   SCORE
========================================================= */

function score(village, query) {

    const name =
        String(village.n).toLowerCase();

    const pin =
        String(village.p);

    const villageId =
        String(village.i ?? "");

    // Exact Village ID match

    if (villageId === query) {
        return 1200;
    }

    // Exact village name match

    if (name === query) {
        return 1000;
    }

    // Village name starts with query

    if (name.startsWith(query)) {
        return 800;
    }

    // Village name contains query

    if (name.includes(query)) {
        return 600;
    }

    // Pincode starts with query

    if (pin.startsWith(query)) {
        return 400;
    }

    // Pincode contains query

    if (pin.includes(query)) {
        return 200;
    }

    return 0;

}

/* =========================================================
   SEARCH
========================================================= */

function searchVillages(text) {

    const query =
        String(text).trim().toLowerCase();

    // Allow exact Village ID searches below 3 characters.

    const exactVillageId = villages.some(
        village =>
            String(village.i ?? "") === query
    );

    if (
        query.length < 3 &&
        !exactVillageId
    ) {

        status.innerHTML =
            "Please enter at least <strong>3 characters</strong> or an exact Village ID.";

        results.hidden = true;
        empty.hidden = true;

        return;

    }

    results.hidden = true;
    empty.hidden = true;

    requestAnimationFrame(() => {

        const found = villages

            .map(v => ({
                ...v,
                score: score(v, query)
            }))

            .filter(v => v.score > 0)

            .sort((a, b) =>
                b.score - a.score ||
                String(a.n).localeCompare(String(b.n))
            )

            .slice(0, 50);

        renderResults(found, query);

    });

}

/* =========================================================
   HTML ESCAPE
========================================================= */

function escapeHTML(value) {

    return String(value).replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );

}

/* =========================================================
   HIGHLIGHT
========================================================= */

function highlight(text, query) {

    const safeText = escapeHTML(text);

    if (!query) {
        return safeText;
    }

    const escapedQuery = query.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );

    return safeText.replace(
        new RegExp(`(${escapedQuery})`, "ig"),
        "<mark>$1</mark>"
    );

}

/* =========================================================
   RESULT CARD
========================================================= */

function createResult(village, query) {

    const folder = folderName(village);

    const villageURL =
        "/" + encodeURIComponent(folder) + "/";

    return `

        <article

            class="resultItem fadeIn"

            tabindex="0"

            role="link"

            data-url="${villageURL}"

        >

            <h2

                class="resultTitle"

            >

                ${highlight(
                    village.n,
                    query
                )}

            </h2>

            <div

                class="resultMeta"

            >

                Village ID
                ${escapeHTML(village.i ?? "N/A")} •

                ${escapeHTML(village.m)} Sub-district •

                ${escapeHTML(village.d)} District •

                Andhra Pradesh •

                Pincode
                ${escapeHTML(village.p)}

            </div>

            <p

                class="resultDescription"

            >

                ${escapeHTML(
                    description(
                        village.n,
                        village.p,
                        village.m,
                        village.d
                    )
                )}

            </p>

        </article>

    `;

}

/* =========================================================
   RENDER
========================================================= */

function renderResults(found, query) {

    if (found.length === 0) {

        results.hidden = true;
        empty.hidden = false;

        status.textContent =
            "No matching Andhra Pradesh villages found.";

        return;

    }

    empty.hidden = true;
    results.hidden = false;

    status.innerHTML =
        `Showing <strong>${found.length}</strong> matching villages`;

    results.innerHTML = `

        <div

            class="resultCount"

        >

            Search Results

        </div>

        ${

            found

                .map(item =>
                    createResult(
                        item,
                        query
                    )
                )

                .join("")

        }

    `;

}

/* =========================================================
   OPEN RESULT
========================================================= */

results.addEventListener(
    "click",
    event => {

        const card =
            event.target.closest(".resultItem");

        if (!card) {
            return;
        }

        window.location.href =
            card.dataset.url;

    }
);

/* =========================================================
   KEYBOARD
========================================================= */

results.addEventListener(
    "keydown",
    event => {

        if (event.key !== "Enter") {
            return;
        }

        const card =
            event.target.closest(".resultItem");

        if (!card) {
            return;
        }

        window.location.href =
            card.dataset.url;

    }
);

/* =========================================================
   SEARCH FORM
========================================================= */

form.addEventListener(
    "submit",
    event => {

        event.preventDefault();

        searchVillages(input.value);

    }
);

/* =========================================================
   ENTER KEY
========================================================= */

input.addEventListener(
    "keydown",
    event => {

        if (event.key === "Enter") {

            event.preventDefault();

            searchVillages(input.value);

        }

    }
);

/* =========================================================
   SEARCH BUTTON
========================================================= */

button.addEventListener(
    "click",
    event => {

        event.preventDefault();

        searchVillages(input.value);

    }
);

/* =========================================================
   WINDOW SEARCH (?q=)
========================================================= */

window.addEventListener(
    "load",
    () => {

        const params =
            new URLSearchParams(window.location.search);

        const q = params.get("q");

        if (q) {

            input.value = q;

            searchVillages(q);

        }

    }
);

/* =========================================================
   INITIALIZE
========================================================= */

async function init() {

    results.hidden = true;
    empty.hidden = true;

    button.disabled = true;
    input.disabled = true;

    status.innerHTML =
        "Loading Andhra Pradesh village database...";

    await loadVillages();

    button.disabled = false;
    input.disabled = false;

    if (villages.length === 0) {

        status.textContent =
            "Andhra Pradesh village database is empty or could not be loaded.";

        return;

    }

    status.innerHTML =
        `Search from <strong>${villages.length.toLocaleString()}</strong> villages across Andhra Pradesh.`;

    input.focus();

}

init();

/* =========================================================
   CONSOLE
========================================================= */

console.log(
    "%cANDHRA PRADESH VILLAGES",
    `
        color:#0f8a5f;
        font-size:18px;
        font-weight:bold;
    `
);

console.log(
    "Powered by VIDHWAAN"
);
