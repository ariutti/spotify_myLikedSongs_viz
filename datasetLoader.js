window.SCRIPT_VERSIONS = window.SCRIPT_VERSIONS || {}; window.SCRIPT_VERSIONS["datasetLoader.js"] = "20261017c";
// DATASET LOADER //////////////////////////////////////////////////////////////
// Lets the user load a JSON dataset by
// + choosing it from the file system (<input type="file" id="dataset_file">);
// + dragging and dropping it anywhere on the page.
//
// The JSON must be an array of tracks (the same format produced by the
// csv_to_json.py script). Once the file has been parsed and validated, the
// global function loadDataset( songList ) (see main.js) rebuilds the whole
// visualization. If the file is not valid, the current dataset is left
// untouched and an error message is shown.

const REQUIRED_NUMERIC_FIELDS = [ "tempo", "danceability", "energy", "valence" ];
const MIN_SONGS = 2; // the axes need a non-zero data range to work

// VERSIONS ////////////////////////////////////////////////////////////////////
// Change SCRIPT_BUILD here AND in the first line of every script below (and the
// ?v= number in index.html) whenever you edit them: the page then tells you if
// the browser is still running an old copy of one of them.
const SCRIPT_BUILD = "20261017c";
const EXPECTED_SCRIPT_VERSIONS = {
  "main.js": SCRIPT_BUILD,
  "filterBox.js": SCRIPT_BUILD,
  "particle.js": SCRIPT_BUILD,
  "savedSong.js": SCRIPT_BUILD,
  "datasetLoader.js": SCRIPT_BUILD
};

// STATUS MESSAGE //////////////////////////////////////////////////////////////
// set at startup if some scripts are old: it stays visible next to every
// later message (otherwise "loaded N songs" would hide it)
let outdatedFilesWarning = "";

function setDatasetStatus( _message, _isError ) {
  const e = document.getElementById("dataset_status");
  if( !e ) return;
  e.textContent = outdatedFilesWarning && _message !== outdatedFilesWarning
                  ? _message + "  |  " + outdatedFilesWarning
                  : _message;
  e.classList.toggle( "error", !!_isError || !!outdatedFilesWarning );
}

// VALIDATION //////////////////////////////////////////////////////////////////
// Checks a single track and fills in what can be inferred.
// Returns null if the track cannot be used.
function normalizeSong( _song ) {
  if( !_song || typeof _song !== "object" ) return null;

  for( const field of REQUIRED_NUMERIC_FIELDS ) {
    if( typeof _song[field] !== "number" || !isFinite( _song[field] ) ) {
      return null;
    }
  }

  if( !_song.id && typeof _song.uri === "string" ) {
    _song.id = _song.uri.split(":").pop();
  }
  if( !_song.id ) return null;

  if( typeof _song.name !== "string" ) _song.name = "(untitled)";

  if( typeof _song.artist === "string" ) {
    _song.artist = [ _song.artist ];
  } else if( !Array.isArray( _song.artist ) ) {
    _song.artist = [];
  }

  return _song;
}

// Parses the text of a JSON file.
// Returns { songs, invalid, duplicates } or { error }.
function parseSongs( _text ) {
  let raw;
  try {
    raw = JSON.parse( _text );
  } catch( e ) {
    return { error: "this is not a valid JSON file (" + e.message + ")." };
  }

  // the dataset is normally an array, but an object of tracks is accepted too
  const list = Array.isArray( raw )
    ? raw
    : ( raw && typeof raw === "object" ? Object.values( raw ) : null );
  if( !list ) {
    return { error: "expected a list of tracks." };
  }

  const songs = [];
  const seen = new Set();
  let invalid = 0;
  let duplicates = 0;

  for( const item of list ) {
    const song = normalizeSong( item );
    if( !song ) { invalid++; continue; }
    // particles use the track id to recognise themselves: it must be unique
    if( seen.has( song.id ) ) { duplicates++; continue; }
    seen.add( song.id );
    songs.push( song );
  }

  if( songs.length < MIN_SONGS ) {
    return { error: "found " + songs.length + " usable track(s), at least " + MIN_SONGS
                    + " are needed (each track needs id, tempo, danceability, energy and valence)." };
  }
  return { songs: songs, invalid: invalid, duplicates: duplicates };
}

// LOADING /////////////////////////////////////////////////////////////////////
// Returns true if the dataset has been loaded.
function loadDatasetFromText( _text, _label ) {
  const result = parseSongs( _text );
  if( result.error ) {
    setDatasetStatus( _label + ": " + result.error, true );
    return false;
  }

  try {
    loadDataset( result.songs );
  } catch( e ) {
    // never fail silently: show the problem in the page and in the console
    console.error( "[dataset] error while building the visualization:", e );
    setDatasetStatus( _label + ": error while building the visualization (" + e.message + "). See the console (F12).", true );
    return false;
  }

  let message = _label + ": loaded " + result.songs.length + " songs";
  const notes = [];
  if( result.invalid )    notes.push( result.invalid + " skipped because incomplete" );
  if( result.duplicates ) notes.push( result.duplicates + " skipped because duplicated" );
  if( notes.length ) message += " (" + notes.join(", ") + ")";
  setDatasetStatus( message + ".", false );
  return true;
}

// a file chosen / dropped before setup() was completed
let pendingDatasetFile = null;

// called by main.js at the end of setup()
function flushPendingDataset() {
  if( pendingDatasetFile ) {
    const file = pendingDatasetFile;
    pendingDatasetFile = null;
    loadDatasetFromFile( file );
  }
}

async function loadDatasetFromFile( _file ) {
  if( !_file ) return;

  // main.js not loaded, or an old version of it (without loadDataset())
  if( typeof loadDataset !== "function" || typeof SETUP_DONE === "undefined" ) {
    setDatasetStatus( "main.js is missing or out of date (loadDataset() not found). "
                      + "Replace it with the new version and reload the page without cache "
                      + "(Ctrl/Cmd + Shift + R). If it still fails, check the console (F12).", true );
    return;
  }

  // p5 has not finished setup() yet: keep the file and load it as soon as
  // main.js calls flushPendingDataset()
  if( !SETUP_DONE ) {
    pendingDatasetFile = _file;
    setDatasetStatus( "The page is still starting up: " + _file.name + " will be loaded as soon as it is ready...", false );
    setTimeout( () => {
      if( pendingDatasetFile && !SETUP_DONE ) {
        setDatasetStatus( "The page did not finish starting up: open the browser console (F12) to see the error.", true );
      }
    }, 4000 );
    return;
  }

  const looksLikeJson = _file.name.toLowerCase().endsWith(".json")
                        || _file.type === "application/json";
  if( !looksLikeJson ) {
    setDatasetStatus( _file.name + ": this does not look like a .json file.", true );
    return;
  }

  console.log( "[dataset] loading", _file.name, "(" + _file.size + " bytes)" );
  setDatasetStatus( "Loading " + _file.name + "...", false );
  let text;
  try {
    text = await _file.text();
  } catch( e ) {
    console.error( "[dataset] could not read the file:", e );
    setDatasetStatus( "Could not read " + _file.name + " (" + e.message + ").", true );
    return;
  }
  loadDatasetFromText( text, _file.name );
}

// EVENTS //////////////////////////////////////////////////////////////////////
function dragHasFiles( _event ) {
  return !!( _event.dataTransfer
             && Array.from( _event.dataTransfer.types || [] ).includes("Files") );
}

window.addEventListener( "DOMContentLoaded", () => {

  // 0. sanity check: the browser may be running old copies of some scripts
  // (cached, or not replaced yet). Every script declares its own version in its
  // first line: compare it with the one expected here.
  const found = window.SCRIPT_VERSIONS || {};
  const outdated = Object.keys( EXPECTED_SCRIPT_VERSIONS )
                    .filter( name => found[name] !== EXPECTED_SCRIPT_VERSIONS[name] );
  if( outdated.length ) {
    outdatedFilesWarning = "Old or missing files: " + outdated.join(", ")
                           + ". Replace them with the new versions and reload the page without cache "
                           + "(Ctrl/Cmd + Shift + R).";
    setDatasetStatus( outdatedFilesWarning, true );
  } else {
    console.log( "[dataset] all scripts are up to date (build " + SCRIPT_BUILD + ")" );
  }

  // 1. choose a file from the file system
  const input = document.getElementById("dataset_file");
  if( input ) {
    input.addEventListener( "change", ( event ) => {
      const chooser = event.target;
      // reset only when we are done with the file, so choosing the same file
      // again fires a new "change" event
      loadDatasetFromFile( chooser.files[0] ).finally( () => { chooser.value = ""; } );
    });
  }

  // 2. drag and drop anywhere on the page.
  // A counter is used because dragenter / dragleave fire also when moving
  // between child elements.
  let dragCounter = 0;

  window.addEventListener( "dragenter", ( event ) => {
    if( !dragHasFiles( event ) ) return;
    event.preventDefault();
    dragCounter++;
    document.body.classList.add("dragging");
  });

  window.addEventListener( "dragover", ( event ) => {
    if( !dragHasFiles( event ) ) return;
    event.preventDefault(); // needed, otherwise the "drop" event is not fired
    event.dataTransfer.dropEffect = "copy";
  });

  window.addEventListener( "dragleave", ( event ) => {
    if( !dragHasFiles( event ) ) return;
    dragCounter = Math.max( 0, dragCounter - 1 );
    if( dragCounter === 0 ) document.body.classList.remove("dragging");
  });

  window.addEventListener( "drop", ( event ) => {
    if( !dragHasFiles( event ) ) return;
    event.preventDefault(); // otherwise the browser would open the file
    dragCounter = 0;
    document.body.classList.remove("dragging");

    const files = event.dataTransfer.files;
    if( files.length > 1 ) {
      setDatasetStatus( "Several files dropped: only " + files[0].name + " will be loaded.", false );
    }
    loadDatasetFromFile( files[0] );
  });
});
