window.SCRIPT_VERSIONS = window.SCRIPT_VERSIONS || {}; window.SCRIPT_VERSIONS["datasetLoader.js"] = "20261221f";
// DATASET LOADER //////////////////////////////////////////////////////////////
// Lets the user load a dataset (Exportify CSV, or JSON) by
// + choosing it from the file system (<input type="file" id="dataset_file">);
// + dragging and dropping it anywhere on the page.
//
// The CSV is the file downloaded from exportify.net, with no conversion needed
// (the export must include the audio features). A JSON array of tracks, the
// format produced by the old csv_to_json.py script, is still accepted. Once the
// file has been parsed and validated, the global function
// loadDataset( songList ) (see main.js) rebuilds the whole visualization. If the
// file is not valid, the current dataset is left untouched and an error message
// is shown.

const REQUIRED_NUMERIC_FIELDS = [ "tempo", "danceability", "energy", "valence" ];
const MIN_SONGS = 2; // the axes need a non-zero data range to work

// VERSIONS ////////////////////////////////////////////////////////////////////
// Change SCRIPT_BUILD here AND in the first line of every script below (and the
// ?v= number in index.html) whenever you edit them: the page then tells you if
// the browser is still running an old copy of one of them.
const SCRIPT_BUILD = "20261221f";
const EXPECTED_SCRIPT_VERSIONS = {
  "main.js": SCRIPT_BUILD,
  "filterBox.js": SCRIPT_BUILD,
  "particle.js": SCRIPT_BUILD,
  "savedSong.js": SCRIPT_BUILD,
  "datasetLoader.js": SCRIPT_BUILD
};

// MISSING DATA ////////////////////////////////////////////////////////////////
// Spotify could not analyse some tracks (very quiet / ambient ones, typically):
// they come with tempo = 0, time signature = 0 and unreliable features. Those
// tracks are kept, but they do not take part in the axes and in the filters.
function isMissingAudioFeatures( _song ) {
  return _song.tempo <= 0 || _song.time_signature === 0;
}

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

// CSV (exportify.net) /////////////////////////////////////////////////////////
// Splits a CSV text into rows of cells. Handles quoted cells, which may contain
// commas, line breaks and doubled quotes ("").
function parseCsvRows( _text ) {
  const text = _text.replace( /^\uFEFF/, "" ); // Exportify files start with a BOM
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for( let i = 0; i < text.length; i++ ) {
    const ch = text[i];
    if( quoted ) {
      if( ch !== '"' ) cell += ch;
      else if( text[i+1] === '"' ) { cell += '"'; i++; }
      else quoted = false;
    } else if( ch === '"' ) {
      quoted = true;
    } else if( ch === "," ) {
      row.push( cell ); cell = "";
    } else if( ch === "\n" || ch === "\r" ) {
      if( ch === "\r" && text[i+1] === "\n" ) i++;
      row.push( cell ); cell = "";
      rows.push( row ); row = [];
    } else {
      cell += ch;
    }
  }
  if( cell !== "" || row.length ) { row.push( cell ); rows.push( row ); }

  return rows.filter( r => r.length > 1 || r[0] !== "" ); // skip empty lines
}

// Exportify column name -> [ field used by the application, converter ]
const toText   = v => v;
const toNumber = v => v.trim() === "" ? null : Number( v );
const toList   = separator => v => v.split( separator ).map( x => x.trim() ).filter( x => x );

const CSV_COLUMNS = {
  "Track URI":        [ "uri", toText ],
  "ISRC":             [ "isrc", toText ],
  "Track Name":       [ "name", toText ],
  "Album Name":       [ "album", toText ],
  "Artist Name(s)":   [ "artist", toList(";") ],
  "Release Date":     [ "release_date", toText ],
  "Duration (ms)":    [ "duration_ms", toNumber ],
  "Popularity":       [ "popularity", toNumber ],
  "Explicit":         [ "explicit", v => v.toLowerCase() === "true" ],
  "Added By":         [ "added_by", toText ],
  "Added At":         [ "added_at", toText ],
  "Genres":           [ "genres", toList(",") ],
  "Record Label":     [ "record_label", toText ],
  "Danceability":     [ "danceability", toNumber ],
  "Energy":           [ "energy", toNumber ],
  "Key":              [ "key", toNumber ],
  "Loudness":         [ "loudness", toNumber ],
  "Mode":             [ "mode", toNumber ],
  "Speechiness":      [ "speechiness", toNumber ],
  "Acousticness":     [ "acousticness", toNumber ],
  "Instrumentalness": [ "instrumentalness", toNumber ],
  "Liveness":         [ "liveness", toNumber ],
  "Valence":          [ "valence", toNumber ],
  "Tempo":            [ "tempo", toNumber ],
  "Time Signature":   [ "time_signature", toNumber ]
};

// Returns { list } (tracks, not yet validated) or { error }.
function parseExportifyCsv( _text ) {
  const rows = parseCsvRows( _text );
  if( !rows.length ) return { error: "the file is empty." };

  const header = rows[0].map( h => h.trim() );
  const required = [ "Track URI", "Tempo", "Danceability", "Energy", "Valence" ];
  const missing = required.filter( h => !header.includes( h ) );
  if( missing.length ) {
    return { error: "missing column(s): " + missing.join(", ")
                    + ". Export from exportify.net including the audio features." };
  }

  const list = rows.slice(1).map( cells => {
    const song = {};
    header.forEach( ( column, i ) => {
      const known = CSV_COLUMNS[column];
      if( known ) song[known[0]] = known[1]( cells[i] || "" );
    });
    if( song.release_date ) song.release_year = Number( song.release_date.slice( 0, 4 ) );
    return song;
  });
  return { list: list };
}

// Parses the text of a CSV or JSON file.
// Returns { songs, invalid, duplicates } or { error }.
function parseSongs( _text ) {
  // JSON starts with "[" or "{", anything else is treated as CSV
  let list;
  if( /^\s*[\[{]/.test( _text ) ) {
    let raw;
    try {
      raw = JSON.parse( _text );
    } catch( e ) {
      return { error: "this is not a valid JSON file (" + e.message + ")." };
    }
    // the dataset is normally an array, but an object of tracks is accepted too
    list = Array.isArray( raw ) ? raw : Object.values( raw );
  } else {
    const result = parseExportifyCsv( _text );
    if( result.error ) return result;
    list = result.list;
  }

  const songs = [];
  const seen = new Set();
  let invalid = 0;
  let duplicates = 0;
  // the same recording can be in the file more than once (liked twice, or
  // present on an album and on a compilation): it has the same ISRC but a
  // different track id. Only one copy is kept: the one liked first.
  const byIsrc = new Map(); // isrc -> position in "songs"
  let sameRecording = 0;

  for( const item of list ) {
    const song = normalizeSong( item );
    if( !song ) { invalid++; continue; }
    // particles use the track id to recognise themselves: it must be unique
    if( seen.has( song.id ) ) { duplicates++; continue; }
    seen.add( song.id );

    if( song.isrc ) {
      if( byIsrc.has( song.isrc ) ) {
        sameRecording++;
        const pos = byIsrc.get( song.isrc );
        if( song.added_at && songs[pos].added_at && song.added_at < songs[pos].added_at ) {
          songs[pos] = song;
        }
        continue;
      }
      byIsrc.set( song.isrc, songs.length );
    }
    songs.push( song );
  }

  if( songs.length < MIN_SONGS ) {
    return { error: "found " + songs.length + " usable track(s), at least " + MIN_SONGS
                    + " are needed (each track needs id, tempo, danceability, energy and valence)." };
  }
  return { songs: songs, invalid: invalid, duplicates: duplicates, sameRecording: sameRecording };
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
  if( result.sameRecording ) notes.push( result.sameRecording + " repeated recordings (same ISRC) merged" );
  const missing = result.songs.filter( isMissingAudioFeatures ).length;
  if( missing )           notes.push( missing + " without audio analysis, shown apart on the right" );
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

  if( !/\.(csv|json)$/i.test( _file.name ) ) {
    setDatasetStatus( _file.name + ": this does not look like a .csv or .json file.", true );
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
