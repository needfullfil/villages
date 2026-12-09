
/* =========================================================
   ANDHRA PRADESH VILLAGES
   SEARCH.JS
========================================================= */

/* =========================================================
   ELEMENTS
========================================================= */

const form =
  document.getElementById(
    "searchForm"
  );

const input =
  document.getElementById(
    "searchInput"
  );

const button =
  document.getElementById(
    "searchButton"
  );

const results =
  document.getElementById(
    "results"
  );

const status =
  document.getElementById(
    "statusArea"
  );

const empty =
  document.getElementById(
    "emptyState"
  );


/* =========================================================
   DATA
========================================================= */

let villages = [];

let villageFolders = new Map();


/* =========================================================
   LOAD JSON
========================================================= */

async function loadVillages() {

  try {

    const response =
      await fetch(
        "0166737256.json",
        {
          cache: "no-store"
        }
      );

    if (!response.ok) {

      throw new Error(
        `Failed to load 0166737256.json: HTTP ${response.status}`
      );

    }

    villages =
      await response.json();

    if (!Array.isArray(villages)) {

      throw new Error(
        "0166737256.json must contain a JSON array."
      );

    }

    assignFolderNames();

    console.log(
      `Loaded ${villages.length} Andhra Pradesh villages.`
    );

  }

  catch(error) {

    console.error(error);

    villages = [];

    villageFolders.clear();

    status.textContent =
      "Unable to load Andhra Pradesh village database. Please try again later.";

  }

}


/* =========================================================
   FOLDER NAME
   Must match the village generation workflow.
========================================================= */

function normalizeFolderName(village) {

  return String(village)

    .toLowerCase()

    .normalize("NFKD")

    .replace(/[^\w]/g, "");

}


function assignFolderNames() {

  villageFolders.clear();

  const folderCounts = new Map();

  for (const village of villages) {

    const baseFolder =

      normalizeFolderName(village.n) +

      String(village.p);

    const count =

      (folderCounts.get(baseFolder) || 0) + 1;

    folderCounts.set(
      baseFolder,
      count
    );

    const folder =

      count === 1

        ? baseFolder

        : baseFolder + String(village.i);

    villageFolders.set(
      String(village.i),
      folder
    );

  }

}


function folderName(village) {

  return (

    villageFolders.get(
      String(village.i)
    ) || (

      normalizeFolderName(village.n) +

      String(village.p)

    )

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

){

  return `${village} village is located in ${mandal} Mandal, ${district} District, Andhra Pradesh, India. Digital village portal for ${village} (${pincode}), Andhra Pradesh. Access Vidhwaan apps, government services, education, emergency contacts, marketplace, employment opportunities and community resources in one place.`;

}


/* =========================================================
   SCORE
========================================================= */

function score(

  village,

  query

){

  const name =
    String(village.n).toLowerCase();

  const pin =
    String(village.p);

  const villageId =
    String(village.i ?? "");

  // Exact Village ID match

  if(

    villageId === query

  ){

    return 1200;

  }

  if(

    name === query

  ){

    return 1000;

  }

  if(

    name.startsWith(query)

  ){

    return 800;

  }

  if(

    name.includes(query)

  ){

    return 600;

  }

  if(

    pin.startsWith(query)

  ){

    return 400;

  }

  if(

    pin.includes(query)

  ){

    return 200;

  }

  return 0;

}


/* =========================================================
   SEARCH
========================================================= */

function searchVillages(

  text

){

  const query =

    text

      .trim()

      .toLowerCase();

  // Allow exact Village ID searches even below 3 characters.

  const exactVillageId = villages.some(

    village =>

      String(village.i ?? "") === query

  );

  if(

    query.length < 3 && !exactVillageId

  ){

    status.innerHTML =

      "Please enter at least <strong>3 characters</strong> or an exact Village ID.";

    results.hidden = true;

    empty.hidden = true;

    return;

  }

  results.hidden = true;

  empty.hidden = true;

  requestAnimationFrame(()=>{

    const found =

      villages

        .map(v=>({

          ...v,

          score:

            score(

              v,

              query

            )

        }))

        .filter(

          v=>v.score>0

        )

        .sort(

          (a,b)=>

            b.score-a.score ||

            String(a.n).localeCompare(String(b.n))

        )

        .slice(

          0,

          50

        );

    renderResults(

      found,

      query

    );

  });

}


/* =========================================================
   HIGHLIGHT
========================================================= */

function highlight(

  text,

  query

){

  if(!query){

    return String(text);

  }

  const escaped =

    query.replace(

      /[.*+?^${}()|[\]\\]/g,

      "\\$&"

    );

  return String(text).replace(

    new RegExp(

      `(${escaped})`,

      "ig"

    ),

    "<mark>$1</mark>"

  );

}


/* =========================================================
   RESULT CARD
========================================================= */

function createResult(

  village,

  query

){

  const folder =

    folderName(village);

  return `

    <article

      class="resultItem fadeIn"

      tabindex="0"

      role="link"

      data-url="/${encodeURIComponent(folder)}/"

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
        ${village.i ?? "N/A"} •

        ${village.m} Mandal •

        ${village.d} District •

        Andhra Pradesh •

        Pincode
        ${village.p}

      </div>

      <p

        class="resultDescription"

      >

        ${description(

          village.n,

          village.p,

          village.m,

          village.d

        )}

      </p>

    </article>

  `;

}


/* =========================================================
   RENDER
========================================================= */

function renderResults(

  found,

  query

){

  if(

    found.length===0

  ){

    results.hidden=true;

    empty.hidden=false;

    status.textContent=

      "No matching Andhra Pradesh villages found.";

    return;

  }

  empty.hidden=true;

  results.hidden=false;

  status.innerHTML=

    `Showing <strong>${found.length}</strong> matching villages`;

  results.innerHTML=

    `

    <div

      class="resultCount"

    >

      Search Results

    </div>

    ${

      found

        .map(

          item=>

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

  event=>{

    const card=

      event.target.closest(

        ".resultItem"

      );

    if(!card){

      return;

    }

    window.location.href=

      card.dataset.url;

  }

);


/* =========================================================
   KEYBOARD
========================================================= */

results.addEventListener(

  "keydown",

  event=>{

    if(

      event.key!=="Enter"

    ){

      return;

    }

    const card=

      event.target.closest(

        ".resultItem"

      );

    if(!card){

      return;

    }

    window.location.href=

      card.dataset.url;

  }

);


/* =========================================================
   SEARCH
========================================================= */

form.addEventListener(

  "submit",

  event=>{

    event.preventDefault();

    searchVillages(

      input.value

    );

  }

);


/* =========================================================
   ENTER KEY
========================================================= */

input.addEventListener(

  "keydown",

  event=>{

    if(

      event.key==="Enter"

    ){

      event.preventDefault();

      searchVillages(

        input.value

      );

    }

  }

);


/* =========================================================
   SEARCH BUTTON
========================================================= */

button.addEventListener(

  "click",

  event=>{

    event.preventDefault();

    searchVillages(

      input.value

    );

  }

);


/* =========================================================
   WINDOW SEARCH (?q=)
========================================================= */

window.addEventListener(

  "load",

  ()=>{

    const params =

      new URLSearchParams(

        window.location.search

      );

    const q =

      params.get(

        "q"

      );

    if(

      q

    ){

      input.value = q;

      searchVillages(

        q

      );

    }

  }

);


/* =========================================================
   INITIALIZE
========================================================= */

async function init(){

  results.hidden = true;

  empty.hidden = true;

  button.disabled = true;

  input.disabled = true;

  status.innerHTML =

    "Loading Andhra Pradesh village database...";

  await loadVillages();

  button.disabled = false;

  input.disabled = false;

  if(villages.length===0){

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
